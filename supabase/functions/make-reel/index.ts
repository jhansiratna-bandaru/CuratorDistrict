import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.4";
import { enforceMaintenance } from "../_shared/maintenance.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });

const SUPABASE_URL = Deno.env.get("SUPABASE_URL") ?? "";
const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
const ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY") ?? "";

const admin = createClient(SUPABASE_URL, SERVICE_KEY);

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

async function currentUser(req: Request) {
  const authHeader = req.headers.get("Authorization") || "";
  if (!authHeader) return null;
  const client = createClient(SUPABASE_URL, ANON_KEY, {
    global: { headers: { Authorization: authHeader } },
  });
  const { data } = await client.auth.getUser();
  return data?.user ?? null;
}

/** Builds the Make payload, keeping only known values. */
function buildPayload(brief: Record<string, unknown>, workspace: string) {
  const durationRaw = Number(brief.duration_seconds);
  const payload: Record<string, unknown> = {
    intent: "create_reel",
    workspace,
    user_request: String(brief.user_request || ""),
    concept: String(brief.concept || ""),
    hook: String(brief.hook || ""),
    script: String(brief.script || ""),
    storyboard: brief.storyboard ?? "",
    content_type: "reel",
    aspect_ratio: String(brief.aspect_ratio || "9:16"),
    duration_seconds: Number.isFinite(durationRaw) && durationRaw > 0 ? durationRaw : 30,
    avatar_required: brief.avatar_required !== false,
    talking_head_required: brief.talking_head_required !== false,
    b_roll_required: brief.b_roll_required !== false,
    captions_required: brief.captions_required !== false,
    approval_before_generation: false,
    approval_before_publish: true,
  };
  if (brief.avatar) payload.avatar = brief.avatar;
  if (brief.caption) payload.caption = brief.caption;
  if (brief.product) payload.product = brief.product;
  if (brief.product_image_url) payload.product_image_url = brief.product_image_url;
  return payload;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  const restricted = await enforceMaintenance(req);
  if (restricted) return restricted;

  try {
    const body = await req.json().catch(() => ({}));
    const action = String(body.action || "create");

    const user = await currentUser(req);
    if (!user) return json({ success: false, message: "Not authenticated" }, 401);
    const { data: isAdminRole } = await admin.rpc("has_role", { _user_id: user.id, _role: "admin" });
    const isAdmin = Boolean(isAdminRole);
    /** Only the job's creator or an admin may read or change an existing job. */
    const ownsJob = async (id: string) => {
      if (!id) return false;
      const { data } = await admin.from("reel_jobs").select("created_by").eq("job_id", id).maybeSingle();
      return Boolean(data) && (isAdmin || data!.created_by === user.id);
    };

    if (action === "status") {
      if (!(await ownsJob(String(body.job_id || "")))) return json({ success: false, message: "Job not found" }, 404);
      const { data, error } = await admin
        .from("reel_jobs")
        .select("job_id, workspace, status, approval_status, asset_url, hook, caption, error, request, created_at")
        .eq("job_id", String(body.job_id || ""))
        .maybeSingle();
      if (error) throw error;
      if (!data) return json({ success: false, message: "Job not found" }, 404);
      return json({ success: true, job: { ...data, request: undefined } });
    }

    if (action === "set_status") {
      if (!(await ownsJob(String(body.job_id || "")))) return json({ success: false, message: "Job not found" }, 404);
      const status = String(body.status || "");
      if (!STATES.includes(status)) return json({ success: false, message: "Unknown status" }, 400);
      const patch: Record<string, unknown> = { status };
      if (body.approval_status) patch.approval_status = String(body.approval_status);
      const { error } = await admin.from("reel_jobs").update(patch).eq("job_id", String(body.job_id || ""));
      if (error) throw error;
      return json({ success: true });
    }

    // create / retry
    const webhook = Deno.env.get("MAKE_REEL_WEBHOOK_URL");
    if (!webhook) return json({ success: false, message: "Reel automation is not configured." }, 500);

    let jobId = String(body.job_id || "");
    let brief: Record<string, unknown> = body.brief || {};
    let workspace = String(body.workspace || "").trim() || "Curator District";
    let callbackToken = crypto.randomUUID();

    if (action === "retry" && jobId) {
      if (!(await ownsJob(jobId))) return json({ success: false, message: "Job not found" }, 404);
      const { data: existing } = await admin
        .from("reel_jobs")
        .select("request, workspace")
        .eq("job_id", jobId)
        .maybeSingle();
      if (!existing) return json({ success: false, message: "Job not found" }, 404);
      const req0 = (existing.request || {}) as Record<string, unknown>;
      brief = (req0.brief as Record<string, unknown>) || {};
      workspace = existing.workspace;
      callbackToken = String(req0.callback_token || callbackToken);
      await admin.from("reel_jobs").update({ status: "queued", error: null }).eq("job_id", jobId);
    } else {
      jobId = `reel_${crypto.randomUUID()}`;
      const { error } = await admin.from("reel_jobs").insert({
        job_id: jobId,
        conversation_id: body.conversation_id ? String(body.conversation_id) : null,
        workspace,
        intent: "create_reel",
        status: "queued",
        approval_status: "pending",
        hook: brief.hook ? String(brief.hook) : null,
        caption: brief.caption ? String(brief.caption) : null,
        product_id: body.product_id || null,
        created_by: user.id,
        request: { brief, callback_token: callbackToken },
      });
      if (error) throw error;
    }

    const payload = {
      ...buildPayload(brief, workspace),
      job_id: jobId,
      callback_token: callbackToken,
      callback_url: `${SUPABASE_URL}/functions/v1/make-reel-callback`,
    };

    let makeStatus = 0;
    let makeBody = "";
    try {
      const resp = await fetch(webhook, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      makeStatus = resp.status;
      makeBody = (await resp.text()).slice(0, 2000);
    } catch (e) {
      makeBody = (e as Error).message;
    }

    if (makeStatus < 200 || makeStatus >= 300) {
      await admin
        .from("reel_jobs")
        .update({
          status: "failed",
          error: `Automation did not accept the request (${makeStatus || "network error"})`,
          make_response: { status: makeStatus, body: makeBody },
        })
        .eq("job_id", jobId);
      return json({
        success: false,
        job_id: jobId,
        retryable: true,
        message: "Reel generation could not be started. You can retry — your brief is saved.",
      });
    }

    await admin
      .from("reel_jobs")
      .update({ status: "generating", make_response: { status: makeStatus, body: makeBody } })
      .eq("job_id", jobId);

    return json({ success: true, job_id: jobId, status: "generating", workspace });
  } catch (e) {
    console.error("[make-reel]", e);
    return json({ success: false, message: (e as Error).message }, 500);
  }
});
