// Multi-scene video pipeline:
// Trigger → Get product → AI script + scenes → Switch (HeyGen presenter scenes /
// Omni-Seedance product scenes) → clip storage → (client stitches + captions) →
// approval → publish.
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
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE_ROLE = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const LOVABLE_API_KEY = Deno.env.get("LOVABLE_API_KEY")!;

type Scene = {
  index: number;
  type: "presenter" | "product";
  narration: string;
  visual_prompt: string;
  duration: number;
  engine: EngineId;
  status: "pending" | "processing" | "ready" | "failed";
  message?: string;
  clip_url?: string | null;
  request_id?: string | null;
  status_url?: string | null;
  response_url?: string | null;
};

type Plan = {
  script: string;
  caption?: string;
  aspect: string;
  resolution: string;
  scenes: Scene[];
};

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

async function requireAdmin(req: Request, admin: any) {
  const auth = req.headers.get("authorization") || "";
  if (!auth.startsWith("Bearer ")) return { error: json({ success: false, message: "Unauthorized" }, 401) };
  const { data, error } = await admin.auth.getUser(auth.slice(7).trim());
  if (error || !data.user) return { error: json({ success: false, message: "Unauthorized" }, 401) };
  const { data: role } = await admin
    .from("user_roles").select("role").eq("user_id", data.user.id).eq("role", "admin").maybeSingle();
  if (!role) return { error: json({ success: false, message: "Forbidden" }, 403) };
  return { user: data.user };
}

async function readPlan(admin: any, productId: string): Promise<Plan | null> {
  const { data } = await admin
    .from("product_ad_videos").select("scene_plan").eq("product_id", productId).maybeSingle();
  return (data?.scene_plan as Plan) || null;
}

async function writePlan(admin: any, productId: string, plan: Plan, status = "processing") {
  const { error } = await admin.from("product_ad_videos").upsert(
    { product_id: productId, video_url: "", status, scene_plan: plan, model: "pipeline" },
    { onConflict: "product_id" },
  );
  if (error) throw error;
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
    const action = String(body.action || "plan");
    const productId = String(body.product_id || "").trim();
    if (!productId) return json({ success: false, message: "product_id required" }, 400);
    const keys = await loadEngineKeys(admin);

    // ---------------- 1. Script + scene breakdown ----------------
    if (action === "plan") {
      const { data: product } = await admin
        .from("products")
        .select("id, title, description, image_url, image_urls")
        .eq("id", productId).maybeSingle();
      if (!product) return json({ success: false, message: "Product not found" }, 404);

      const presenterEngine: EngineId = "heygen";
      const sceneEngine = (ENGINES[body.scene_engine as EngineId] ? body.scene_engine : "seedance-2") as EngineId;
      const usePresenter = body.presenter !== false;
      const aspect = String(body.aspect_ratio || "9:16");
      const resolution = String(body.resolution || "1080p");
      const totalDuration = Number(body.total_duration) || 24;

      const prompt = `Product: ${product.title}
Details: ${String(product.description || "").slice(0, 800)}
Brief: ${String(body.brief || "High-energy social ad for a deal-hunting audience.")}

Write a short-form social video ad (${totalDuration}s total, ${aspect}).
${usePresenter ? "Include 1-2 PRESENTER scenes (a spokesperson talking to camera) and the rest PRODUCT scenes (cinematic product / lifestyle b-roll)." : "All scenes are PRODUCT scenes (cinematic product / lifestyle b-roll)."}
Return ONLY JSON, no markdown:
{"script":"full voiceover script","caption":"instagram caption","scenes":[{"type":"presenter"|"product","narration":"spoken line for this scene","visual_prompt":"detailed visual direction","duration":6}]}
Keep 3-5 scenes. Never mention exact prices.`;

      const aiRes = await fetch("https://ai.gateway.lovable.dev/v1/responses", {
        method: "POST",
        headers: { Authorization: `Bearer ${LOVABLE_API_KEY}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          model: "openai/gpt-5.6-sol",
          input: [
            { role: "system", content: "You are an award-winning short-form ad director. You reply with raw JSON only." },
            { role: "user", content: prompt },
          ],
        }),
      });
      const aiText = await aiRes.text();
      if (!aiRes.ok) {
        return json({ success: false, message: `Script generation failed (${aiRes.status}): ${aiText.slice(0, 300)}` }, aiRes.status);
      }
      const aiJson = JSON.parse(aiText);
      const raw: string =
        aiJson.output_text ||
        aiJson?.output?.flatMap((o: any) => o?.content || [])?.map((c: any) => c?.text || "")?.join("") ||
        "";
      const match = raw.match(/\{[\s\S]*\}/);
      if (!match) return json({ success: false, message: "AI returned no usable script." }, 502);
      const parsed = JSON.parse(match[0]);

      const scenes: Scene[] = (parsed.scenes || []).slice(0, 6).map((s: any, i: number) => {
        const type: "presenter" | "product" = usePresenter && s.type === "presenter" ? "presenter" : "product";
        const engine = type === "presenter" ? presenterEngine : sceneEngine;
        const cap = ENGINES[engine];
        const want = Number(s.duration) || cap.durations[0];
        return {
          index: i,
          type,
          narration: String(s.narration || "").slice(0, 600),
          visual_prompt: String(s.visual_prompt || "").slice(0, 900),
          duration: cap.durations.reduce((p, c) => (Math.abs(c - want) < Math.abs(p - want) ? c : p), cap.durations[0]),
          engine,
          status: "pending",
          clip_url: null,
        };
      });
      if (!scenes.length) return json({ success: false, message: "AI produced no scenes." }, 502);

      const plan: Plan = {
        script: String(parsed.script || ""),
        caption: String(parsed.caption || ""),
        aspect,
        resolution,
        scenes,
      };
      await writePlan(admin, productId, plan, "planned");
      return json({ success: true, plan });
    }

    const plan = await readPlan(admin, productId);
    if (!plan) return json({ success: false, message: "No scene plan yet. Generate the script first." }, 404);

    // ---------------- 2. Render one scene on its engine ----------------
    if (action === "render_scene") {
      const idx = Number(body.index);
      const scene = plan.scenes[idx];
      if (!scene) return json({ success: false, message: "Scene not found" }, 404);

      const { data: product } = await admin
        .from("products").select("image_url, image_urls").eq("id", productId).maybeSingle();
      const imageUrls = [product?.image_url, ...(Array.isArray(product?.image_urls) ? product!.image_urls : [])]
        .filter((u: unknown): u is string => typeof u === "string" && /^https?:\/\//.test(u));

      const cap = ENGINES[scene.engine];
      try {
        const ref = await submitJob({
          engine: scene.engine,
          prompt: scene.visual_prompt || scene.narration,
          script: scene.narration,
          imageUrls,
          duration: scene.duration,
          aspect: pick(plan.aspect, cap.aspects, cap.aspects[0]),
          resolution: pick(plan.resolution, cap.resolutions, cap.resolutions[0]),
          keys,
        });
        scene.status = "processing";
        scene.message = "Queued…";
        scene.request_id = ref.jobId;
        scene.status_url = ref.statusUrl;
        scene.response_url = ref.responseUrl;
      } catch (e: any) {
        scene.status = "failed";
        scene.message = e?.message || "Submit failed";
      }
      plan.scenes[idx] = scene;
      await writePlan(admin, productId, plan);
      return json({ success: scene.status !== "failed", scene });
    }

    // ---------------- 3. Poll a scene, store the clip ----------------
    if (action === "scene_status") {
      const idx = Number(body.index);
      const scene = plan.scenes[idx];
      if (!scene) return json({ success: false, message: "Scene not found" }, 404);
      if (scene.status === "ready" || scene.status === "failed" || scene.status === "pending") {
        return json({ success: true, scene });
      }
      const res = await pollJob(
        scene.engine,
        { jobId: scene.request_id || null, statusUrl: scene.status_url || null, responseUrl: scene.response_url || null },
        keys,
      );
      if (res.status === "ready" && res.videoUrl) {
        scene.clip_url = await mirrorToStorage(
          admin, scene.engine, res.videoUrl,
          `pipeline/${productId}/scene-${idx}-${Date.now()}.mp4`, keys,
        );
        scene.status = "ready";
        scene.message = undefined;
      } else if (res.status === "failed") {
        scene.status = "failed";
        scene.message = res.message;
      } else {
        scene.message = res.message;
      }
      plan.scenes[idx] = scene;
      await writePlan(admin, productId, plan);
      return json({ success: true, scene });
    }

    // ---------------- 4. Approval / final master ----------------
    if (action === "save_final") {
      const videoUrl = String(body.video_url || "").trim();
      if (!videoUrl) return json({ success: false, message: "video_url required" }, 400);
      const { error } = await admin.from("product_ad_videos").upsert(
        {
          product_id: productId,
          video_url: videoUrl,
          original_video_url: videoUrl,
          status: "ready",
          approved: body.approved === true,
          scene_plan: plan,
          model: "pipeline",
          aspect_ratio: plan.aspect,
        },
        { onConflict: "product_id" },
      );
      if (error) throw error;
      return json({ success: true, video_url: videoUrl });
    }

    return json({ success: false, message: `Unknown action: ${action}` }, 400);
  } catch (e: any) {
    console.error("[video-pipeline]", e);
    return json({ success: false, message: e?.message || String(e) }, 500);
  }
});
