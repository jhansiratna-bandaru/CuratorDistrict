import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.4";
import { enforceMaintenance } from "../_shared/maintenance.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, content-type, apikey",
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });

const admin = createClient(
  Deno.env.get("SUPABASE_URL") ?? "",
  Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "",
);

const STATES = [
  "draft",
  "queued",
  "generating",
  "qc",
  "ready_for_review",
  "approved",
  "publishing",
  "published",
  "failed",
];

/** Make posts the finished reel (or a failure) back here using the job's callback token. */
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  const restricted = await enforceMaintenance(req);
  if (restricted) return restricted;

  try {
    const body = await req.json().catch(() => ({}));
    const jobId = String(body.job_id || "");
    const token = String(body.callback_token || "");
    if (!jobId || !token) return json({ success: false, message: "job_id and callback_token are required" }, 400);

    const { data: job } = await admin
      .from("reel_jobs")
      .select("job_id, request")
      .eq("job_id", jobId)
      .maybeSingle();
    if (!job) return json({ success: false, message: "Unknown job" }, 404);

    const expected = String((job.request as any)?.callback_token || "");
    if (!expected || expected !== token) return json({ success: false, message: "Invalid callback token" }, 403);

    const assetUrl = body.asset_url || body.video_url || body.url || null;
    let status = String(body.status || "").trim();
    if (!STATES.includes(status)) status = body.error ? "failed" : assetUrl ? "ready_for_review" : "generating";

    const patch: Record<string, unknown> = { status };
    if (assetUrl) patch.asset_url = String(assetUrl);
    if (body.caption) patch.caption = String(body.caption);
    if (body.hook) patch.hook = String(body.hook);
    patch.error = body.error ? String(body.error) : null;

    const { error } = await admin.from("reel_jobs").update(patch).eq("job_id", jobId);
    if (error) throw error;

    return json({ success: true, job_id: jobId, status });
  } catch (e) {
    console.error("[make-reel-callback]", e);
    return json({ success: false, message: (e as Error).message }, 500);
  }
});
