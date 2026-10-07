// AI video generation for product reels/stories.
// Multi-engine: Seedance 2.0 / 2.5 (fal), Google Omni (Veo) and HeyGen avatars.
// The function name is kept for backwards-compatibility with existing clients.
import { createClient } from "npm:@supabase/supabase-js@2";
import {
  ENGINES,
  loadEngineKeys,
  mirrorToStorage,
  pick,
  pollJob,
  submitJob,
  type EngineId,
} from "../_shared/video-engines.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
  "Access-Control-Allow-Methods": "POST, GET, OPTIONS",
};

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE_ROLE = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

type VideoRow = {
  product_id: string;
  video_url: string;
  status: string;
  model: string | null;
  engine: string | null;
  resolution: string | null;
  prompt: string | null;
  duration_seconds: number | null;
  aspect_ratio: string | null;
  request_id: string | null;
  status_url: string | null;
  response_url: string | null;
};

const SELECT_COLS =
  "product_id, video_url, status, model, engine, resolution, prompt, duration_seconds, aspect_ratio, request_id, status_url, response_url";

function getAccessToken(req: Request) {
  const auth = req.headers.get("authorization") || req.headers.get("Authorization");
  if (!auth?.startsWith("Bearer ")) return null;
  return auth.slice(7).trim() || null;
}

async function requireAdmin(req: Request, admin: any) {
  const accessToken = getAccessToken(req);
  if (!accessToken) return { error: json({ success: false, message: "Unauthorized" }, 401) };
  const { data: authData, error: authError } = await admin.auth.getUser(accessToken);
  if (authError || !authData.user) return { error: json({ success: false, message: "Unauthorized" }, 401) };
  const { data: adminRole } = await admin
    .from("user_roles").select("role")
    .eq("user_id", authData.user.id).eq("role", "admin").maybeSingle();
  if (!adminRole) return { error: json({ success: false, message: "Forbidden" }, 403) };
  return { user: authData.user };
}

async function upsertVideoRow(admin: any, row: Partial<VideoRow> & { product_id: string; video_url: string; status: string }) {
  const { error } = await admin.from("product_ad_videos").upsert(row, { onConflict: "product_id" });
  if (error) throw error;
}

async function markFailed(admin: any, row: VideoRow, message: string) {
  await upsertVideoRow(admin, { ...row, video_url: "", status: "failed" });
  return json({ success: true, status: "failed", message }, 200);
}

async function resolveExisting(admin: any, row: VideoRow, keys: any) {
  if (row.status === "ready" && row.video_url) {
    return json({ success: true, status: "ready", video_url: row.video_url }, 200);
  }
  if (!row.status_url) {
    return markFailed(admin, row, "Missing request reference. Please generate again.");
  }
  const engine = (row.engine || "seedance-2") as EngineId;
  const res = await pollJob(
    engine,
    { jobId: row.request_id, statusUrl: row.status_url, responseUrl: row.response_url },
    keys,
  );

  if (res.status === "ready" && res.videoUrl) {
    const finalUrl = await mirrorToStorage(
      admin, engine, res.videoUrl, `${engine}/${row.product_id}-${Date.now()}.mp4`, keys,
    );
    await upsertVideoRow(admin, { ...row, video_url: finalUrl, status: "ready" });
    return json({ success: true, status: "ready", video_url: finalUrl }, 200);
  }
  if (res.status === "failed") {
    return markFailed(admin, row, res.message || "Generation failed");
  }
  await upsertVideoRow(admin, { ...row, video_url: row.video_url || "", status: "processing" });
  return json({ success: true, status: "processing", message: res.message || "Still generating video…" }, 200);
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  const admin = createClient(SUPABASE_URL, SERVICE_ROLE, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  try {
    const auth = await requireAdmin(req, admin);
    if (auth.error) return auth.error;

    const body = await req.json().catch(() => ({}));
    const action = body.action || "generate";
    const keys = await loadEngineKeys(admin);

    if (action === "test") {
      let falCheck: string | null = null;
      if (keys.FAL_KEY) {
        try {
          const r = await fetch("https://queue.fal.run/bytedance/seedance-2.5/reference-to-video", {
            method: "POST",
            headers: { Authorization: `Key ${keys.FAL_KEY}`, "Content-Type": "application/json" },
            body: JSON.stringify({}),
          });
          const t = await r.text();
          falCheck = r.status === 401 || r.status === 403
            ? `Invalid fal key (${r.status})`
            : `ok (${r.status}) ${t.slice(0, 160)}`;
        } catch (e: any) {
          falCheck = `network error: ${e?.message || e}`;
        }
      } else {
        falCheck = "no fal key configured";
      }
      return json({
        fal_check: falCheck,
        ok: true,
        engines: {
          "seedance-2": !!keys.FAL_KEY,
          "seedance-25": !!keys.FAL_KEY,
          omni: !!(keys.GOOGLE_API_KEY || keys.LOVABLE_API_KEY),
          heygen: !!(keys.HEYGEN_API_KEY && keys.heygenAvatarId && keys.heygenVoiceId),
        },
      });
    }

    const productId = String(body.product_id || "").trim();
    if (!productId) return json({ success: false, status: "failed", message: "product_id required" }, 200);

    const { data: existingRow } = await admin
      .from("product_ad_videos")
      .select(SELECT_COLS)
      .eq("product_id", productId)
      .maybeSingle<VideoRow>();

    if (action === "status") {
      if (!existingRow) return json({ success: false, message: "No generation found." }, 404);
      return await resolveExisting(admin, existingRow, keys);
    }

    const force = body.force === true;
    if (!force && existingRow && (existingRow.status === "processing" || existingRow.status === "ready")) {
      return await resolveExisting(admin, existingRow, keys);
    }

    const engine = (ENGINES[body.engine as EngineId] ? body.engine : "seedance-2") as EngineId;
    const cap = ENGINES[engine];

    const { data: product, error: productErr } = await admin
      .from("products")
      .select("id, title, short_description, full_description, image_url, image_urls")
      .eq("id", productId).maybeSingle();
    if (productErr) console.error("[generate-kling-video] product lookup failed", productErr);
    if (!product) return json({ success: false, status: "failed", message: "Product not found" }, 200);

    const startImage = product.image_url || (Array.isArray(product.image_urls) ? product.image_urls[0] : null);
    if (cap.needsImage && !startImage) {
      return json({ success: false, status: "failed", message: "Product has no image to animate" }, 200);
    }

    const aspect = pick(String(body.aspect_ratio || "9:16"), cap.aspects, cap.aspects[0]);
    const finalPrompt =
      (body.prompt && String(body.prompt).trim()) ||
      `Cinematic product showcase of ${product.title}. Smooth slow camera dolly-in, soft studio lighting, premium commercial advertisement, vivid colors, sharp focus, ${aspect} format.`;

    const requestedDuration = Number(body.duration) || cap.durations[0];
    const duration = cap.durations.includes(requestedDuration)
      ? requestedDuration
      : cap.durations.reduce((p, c) => (Math.abs(c - requestedDuration) < Math.abs(p - requestedDuration) ? c : p), cap.durations[0]);
    const resolution = pick(String(body.resolution || "1080p"), cap.resolutions, cap.resolutions[cap.resolutions.length - 1]);

    const imageUrls = [startImage, ...(Array.isArray(product.image_urls) ? product.image_urls : [])]
      .filter((u: unknown): u is string => typeof u === "string" && /^https?:\/\//.test(u));

    let ref;
    try {
      ref = await submitJob({
        engine,
        prompt: finalPrompt,
        script: body.script || `${product.title}. ${String(product.short_description || product.full_description || "").slice(0, 400)}`,
        imageUrls,
        duration,
        aspect,
        resolution,
        generateAudio: body.generate_audio !== false,
        keys,
      });
    } catch (e: any) {
      console.error("[generate-kling-video] submit failed", engine, e?.message || e);
      // 200 so the client can read the real reason instead of "non-2xx status code".
      return json({ success: false, status: "failed", message: e?.message || "Video engine error" }, 200);
    }

    const row: VideoRow = {
      product_id: productId,
      video_url: "",
      status: "processing",
      model: engine,
      engine,
      resolution,
      prompt: finalPrompt,
      duration_seconds: duration,
      aspect_ratio: aspect,
      request_id: ref.jobId,
      status_url: ref.statusUrl,
      response_url: ref.responseUrl,
    };

    await upsertVideoRow(admin, row);
    return json({
      success: true,
      status: "processing",
      engine,
      request_id: ref.jobId,
      message: `${cap.label} is generating your video. We'll keep checking until it's ready.`,
    }, 202);
  } catch (error: any) {
    console.error(error);
    return json({ success: false, status: "failed", message: error?.message || String(error) }, 200);
  }
});

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}
