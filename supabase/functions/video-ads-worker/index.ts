// API for the render worker on the admin's PC (ComfyUI + ElevenLabs + FFmpeg).
// The PC always calls out to CD; CD never calls into the PC. Auth is one shared secret,
// VIDEO_ADS_WORKER_TOKEN, sent as the x-worker-token header and kept only in backend secrets
// and on the worker machine. The worker only sees runs the admin approved (status queued/rendering).
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { serviceClient } from "../_shared/caller.ts";
import { enforceMaintenance } from "../_shared/maintenance.ts";

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });
const fail = (message: string, status = 400) => json({ success: false, message }, status);
const db = () => serviceClient();

// Finished videos share the existing public ad-videos bucket under their own folder (new public buckets are blocked in this workspace).
const PUBLIC_BUCKET = "ad-videos";
const PRIVATE_BUCKET = "video-ads-private";
const SIGNED_SECONDS = 60 * 60;
/** A claimed job with no result after this long goes back to the queue. */
const STALE_MINUTES = 90;

function sameSecret(a: string, b: string) {
  if (!a || !b || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

/** Product photo / face sources: CD listing URLs pass through; private uploads get signed URLs. */
async function sourceUrl(path: string): Promise<string | null> {
  if (/^https?:\/\//i.test(path)) return path;
  const { data } = await db().storage.from(PRIVATE_BUCKET).createSignedUrl(path, SIGNED_SECONDS);
  return data?.signedUrl ?? null;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  const restricted = await enforceMaintenance(req);
  if (restricted) return restricted;

  const secret = Deno.env.get("VIDEO_ADS_WORKER_TOKEN") || "";
  if (!secret) return fail("Worker is not configured.", 503);
  if (!sameSecret(req.headers.get("x-worker-token") || "", secret)) return fail("Not allowed.", 401);

  try {
    const body = await req.json().catch(() => ({}));
    const action = String(body.action || "");

    if (action === "claim") {
      // Return stale claims to the queue first.
      const staleBefore = new Date(Date.now() - STALE_MINUTES * 60_000).toISOString();
      await db().from("video_ad_items").update({ status: "queued", claimed_at: null })
        .eq("status", "rendering").lt("claimed_at", staleBefore);

      const { data: candidates } = await db().from("video_ad_items")
        .select("id, run_id, video_ad_runs!inner(status)")
        .eq("status", "queued")
        .in("video_ad_runs.status", ["queued", "rendering", "review"])
        .order("created_at").limit(5);

      for (const cand of candidates || []) {
        // Atomic: only one worker can move it from queued → rendering.
        const { data: claimed } = await db().from("video_ad_items")
          .update({ status: "rendering", claimed_at: new Date().toISOString(), error: null })
          .eq("id", cand.id).eq("status", "queued").select("*").maybeSingle();
        if (!claimed) continue;
        const { data: run } = await db().from("video_ad_runs").select("*").eq("id", claimed.run_id).single();
        if (run.status === "queued") await db().from("video_ad_runs").update({ status: "rendering" }).eq("id", run.id);
        const photos = (await Promise.all((run.photo_paths || []).map(sourceUrl))).filter(Boolean);
        const face = run.face_choice === "own" && run.face_asset_path ? await sourceUrl(run.face_asset_path) : null;
        return json({
          success: true,
          job: {
            item_id: claimed.id, run_id: run.id, angle_type: claimed.angle_type, card_text: claimed.card_text,
            script: claimed.script, caption: claimed.caption, remake_note: claimed.remake_count ? claimed.qa_notes : null,
            brief: run.brief, photos, face_choice: run.face_choice, avatar_id: run.avatar_id, face_url: face,
            voice_choice: run.voice_choice, music: run.music,
          },
        });
      }
      return json({ success: true, job: null });
    }

    const itemId = String(body.item_id || "");
    const { data: item } = await db().from("video_ad_items").select("id, run_id, status").eq("id", itemId).maybeSingle();
    if (!item) return fail("Unknown job.", 404);
    if (item.status !== "rendering") return fail("This job is not being rendered.", 409);
    const base = `seller-video-ads/${item.run_id}/${item.id}/${Date.now()}`;

    if (action === "upload_urls") {
      const video = await db().storage.from(PUBLIC_BUCKET).createSignedUploadUrl(`${base}.mp4`);
      const cover = await db().storage.from(PUBLIC_BUCKET).createSignedUploadUrl(`${base}.jpg`);
      if (video.error || cover.error) throw video.error || cover.error;
      return json({
        success: true,
        video: { path: video.data.path, upload_url: video.data.signedUrl },
        cover: { path: cover.data.path, upload_url: cover.data.signedUrl },
      });
    }

    if (action === "complete") {
      const videoPath = String(body.video_path || "");
      const coverPath = String(body.cover_path || "");
      if (!videoPath.startsWith(`${item.run_id}/${item.id}/`) || !coverPath.startsWith(`${item.run_id}/${item.id}/`)) {
        return fail("Upload paths do not match this job.");
      }
      const pub = (p: string) => db().storage.from(PUBLIC_BUCKET).getPublicUrl(p).data.publicUrl;
      const duration = Number(body.duration_seconds);
      const credits = Math.max(0, Math.round(Number(body.voice_credits_used) || 0));
      // Trusted sellers get videos that pass the automatic checks right away; everything else
      // waits in "qa" for the admin's human check.
      const { data: runRow } = await db().from("video_ad_runs").select("seller_id").eq("id", item.run_id).single();
      const { data: sellerRow } = await db().from("video_ad_sellers").select("trusted").eq("seller_id", runRow?.seller_id).maybeSingle();
      const autoPass = body.auto_qa?.pass === true;
      const nextStatus = sellerRow?.trusted && autoPass ? "ready" : "qa";
      await db().from("video_ad_items").update({
        status: nextStatus, video_url: pub(videoPath), cover_url: pub(coverPath),
        duration_seconds: Number.isFinite(duration) ? duration : null,
        qa: { auto: body.auto_qa ?? null }, claimed_at: null,
      }).eq("id", item.id);
      if (credits) {
        const { data: run } = await db().from("video_ad_runs").select("voice_credits_used").eq("id", item.run_id).single();
        await db().from("video_ad_runs").update({ voice_credits_used: (run?.voice_credits_used || 0) + credits }).eq("id", item.run_id);
      }
      if (nextStatus === "ready") {
        const { data: rest } = await db().from("video_ad_items").select("status").eq("run_id", item.run_id);
        if ((rest || []).every((r: { status: string }) => ["ready", "approved", "posted", "pulled"].includes(r.status))) {
          await db().from("video_ad_runs").update({ status: "review" }).eq("id", item.run_id);
        }
      }
      return json({ success: true, status: nextStatus });
    }

    if (action === "fail") {
      await db().from("video_ad_items").update({
        status: "failed", error: String(body.error || "Render failed").slice(0, 1000), claimed_at: null,
      }).eq("id", item.id);
      return json({ success: true });
    }

    return fail("Unknown action.");
  } catch (e) {
    console.error("[video-ads-worker]", e);
    return fail((e as Error).message || "Something went wrong.", 500);
  }
});
