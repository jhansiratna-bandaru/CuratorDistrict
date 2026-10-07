import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { aiGatewayMessage } from "../_shared/ai-gateway-error.ts";
import { aiFetch } from "../_shared/ai-fetch.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

function jsonResp(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const LOVABLE_API_KEY = Deno.env.get("LOVABLE_API_KEY");
    if (!LOVABLE_API_KEY) throw new Error("LOVABLE_API_KEY not configured");
    const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
    const SERVICE_ROLE = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const SUPABASE_ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY")!;
    const supabase = createClient(SUPABASE_URL, SERVICE_ROLE);

    // ── Auth: require a real signed-in user so we can charge credits ─────
    const auth = req.headers.get("Authorization") || "";
    const token = auth.replace(/^Bearer\s+/i, "").trim();
    if (!token) return jsonResp({ error: "unauthorized" }, 401);
    const userClient = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      global: { headers: { Authorization: `Bearer ${token}` } },
    });
    const { data: userData, error: userErr } = await userClient.auth.getUser();
    if (userErr || !userData?.user) return jsonResp({ error: "unauthorized" }, 401);
    const userId = userData.user.id;

    const body = await req.json();
    const prompt = String(body?.prompt || "").trim();
    const folder = String(body?.folder || "canvas").replace(/[^a-zA-Z0-9_\-/]/g, "");
    const aspectRatio = String(body?.aspectRatio || "").trim();
    const MODEL_ALIASES: Record<string, string> = {
      "narratrix-pro": "google/gemini-3-pro-image",
      "gemini-3-pro": "google/gemini-3-pro-image",
      "nano-banana": "google/gemini-2.5-flash-image",
      "nano-banana-2": "google/gemini-3.1-flash-image",
      "gemini-flash-image": "google/gemini-2.5-flash-image",
      "chatgpt-image": "openai/gpt-image-2",
      "gpt-image-2": "openai/gpt-image-2",
      "gpt-image-mini": "openai/gpt-image-1-mini",
    };
    const rawModel = String(body?.model || "narratrix-pro").trim();
    const modelId = MODEL_ALIASES[rawModel] || (rawModel.includes("/") ? rawModel : MODEL_ALIASES["narratrix-pro"]);
    const allowedAspects = new Set(["1:1", "16:9", "9:16", "4:3", "3:4", "21:9", "3:2", "2:3"]);
    const safeAspect = allowedAspects.has(aspectRatio) ? aspectRatio : "";
    const rawReferenceLabels: string[] = Array.isArray(body?.referenceLabels)
      ? body.referenceLabels.map((v: any) => String(v || "").trim()).slice(0, 10)
      : [];
    const referenceInputs: Array<{ url: string; label: string; tagNumber: number }> = Array.isArray(body?.referenceUrls)
      ? body.referenceUrls
          .map((u: any, i: number) => ({ url: String(u || ""), label: rawReferenceLabels[i] || `Reference image ${i + 1}`, tagNumber: i + 1 }))
          .filter((r: { url: string }) => /^https?:\/\//.test(r.url))
          .slice(0, 10)
      : [];
    const creditCost = Math.max(1, Math.min(24, Number(body?.creditCost) || 2));
    const creditLabel = String(body?.creditLabel || "canvas-image").slice(0, 80);
    const editMode = body?.editMode === true || String(body?.editMode || "") === "spatial";
    if (!prompt) {
      return jsonResp({ error: "prompt required" }, 400);
    }

    // ── Charge credits BEFORE we hit the AI gateway ─────────────────────
    const { data: spendRes, error: spendErr } = await supabase.rpc("spend_credits", {
      _user_id: userId,
      _amount: creditCost,
      _generation_id: null,
      _meta: { source: "canvas", label: creditLabel, folder },
    });
    if (spendErr) {
      console.error("[canvas-generate-image] spend_credits failed", spendErr);
      return jsonResp({ error: "Could not charge credits. Please retry." }, 500);
    }
    const spend = (spendRes ?? {}) as { ok?: boolean; balance?: number; error?: string };
    if (!spend.ok) {
      return jsonResp({
        error: "insufficient_credits",
        needed: creditCost,
        balance: spend.balance ?? 0,
      }, 402);
    }
    const newBalance = spend.balance ?? 0;
    const refund = async (reason: string) => {
      try {
        await supabase.from("credit_transactions").insert({
          user_id: userId, delta: creditCost, reason: "refund",
          meta: { source: "canvas", label: creditLabel, failure: reason },
        });
        const { data: cur } = await supabase
          .from("user_credits").select("balance").eq("user_id", userId).maybeSingle();
        if (cur) {
          await supabase.from("user_credits")
            .update({ balance: (cur.balance || 0) + creditCost })
            .eq("user_id", userId);
        }
      } catch (e) { console.error("[canvas-generate-image] refund failed", e); }
    };

    const MAX_REF_BYTES = 25 * 1024 * 1024; // safety margin under 30MB
    const sanitizedRefs: Array<{ url: string; label: string; tagNumber: number }> = [];
    const dropped: string[] = [];
    for (const ref of referenceInputs) {
      const raw = ref.url;
      let u = raw;
      const m = u.match(/^(https?:\/\/[^/]+)\/storage\/v1\/object\/public\/(.+)$/);
      const isStorageRef = Boolean(m);
      if (m) {
        u = `${m[1]}/storage/v1/render/image/public/${m[2]}${u.includes("?") ? "&" : "?"}width=1280&quality=75&resize=contain`;
      }
      try {
        const head = await fetch(u, { method: "HEAD" });
        const type = head.headers.get("content-type") || "";
        if (isStorageRef && (!head.ok || (type && !type.startsWith("image/")))) {
          dropped.push(raw);
          continue;
        }
        if (!isStorageRef && head.ok && type && !type.startsWith("image/")) {
          dropped.push(raw);
          continue;
        }
        const len = Number(head.headers.get("content-length") || "0");
        if (len && len > MAX_REF_BYTES) { dropped.push(raw); continue; }
      } catch (_) { /* ignore HEAD failures, let gateway try */ }
      sanitizedRefs.push({ url: u, label: ref.label, tagNumber: ref.tagNumber });
    }
    if (dropped.length) console.warn("[canvas-generate-image] dropped oversized refs:", dropped.length);

    const aspectPreface = safeAspect
      ? `Generate this image in EXACTLY ${safeAspect} aspect ratio (${
          safeAspect === "9:16" || safeAspect === "3:4" || safeAspect === "2:3"
            ? "vertical / portrait, taller than wide"
            : safeAspect === "1:1"
            ? "square"
            : "horizontal / landscape, wider than tall"
        }). The output MUST match this aspect ratio precisely. `
      : "";
    const finalPrompt = `${aspectPreface}${prompt}${safeAspect ? `\n\nOUTPUT ASPECT RATIO: ${safeAspect}.` : ""}`;
    const isOpenAIImage = modelId.startsWith("openai/");
    let reqBody: Record<string, unknown>;
    if (isOpenAIImage) {
      const refNote = sanitizedRefs.length
        ? `\n\nReference notes supplied by the user: ${sanitizedRefs.map((r) => `${r.label || `Reference ${r.tagNumber}`} (${r.url})`).join("; ")}.`
        : "";
      reqBody = {
        model: modelId,
        prompt: `${finalPrompt}${refNote}`,
        quality: "low",
        size: "auto",
        n: 1,
        stream: false,
      };
    } else {
      const userContent: any[] = [];
      sanitizedRefs.forEach((ref, idx) => {
        const label = ref.label || `Reference image ${ref.tagNumber}`;
        if (editMode && idx === 0) {
          userContent.push({ type: "text", text: `BASE IMAGE TO EDIT — <<<image_${ref.tagNumber}>>> ${label}. This is the SOURCE PHOTOGRAPH. The output must be THIS EXACT SCENE re-rendered from the requested new camera angle. Keep the same subject identity, face, hair, costume, props, wall materials, colours, light sources, colour grade and time of day. Do not invent a different person, different room, different wardrobe or different lighting. Any area newly revealed by the camera move must be inpainted so it is geometrically and stylistically consistent with this base image.` });
          userContent.push({ type: "image_url", image_url: { url: ref.url } });
          return;
        }
        userContent.push({ type: "text", text: `LOCKED VISUAL REFERENCE — <<<image_${ref.tagNumber}>>> ${label}. This image is mandatory continuity input; match it exactly when the prompt refers to this tag.` });
        userContent.push({ type: "image_url", image_url: { url: ref.url } });
      });
      userContent.push({ type: "text", text: finalPrompt });

      reqBody = {
        model: modelId,
        messages: [
          {
            role: "system",
            content: editMode
              ? "You are a photographic 3D re-projection engine performing a spatial camera edit on a supplied base photograph. You NEVER generate a new scene. You re-render the SAME scene, the SAME subject and the SAME environment from the exact camera transform requested, preserving identity, geometry, materials, lighting direction, shadows and colour grade. Only occluded regions revealed by the camera move may be newly synthesised, and they must match the base image perfectly. Do not add tilt, dutch angle, crop, zoom, stylisation or composition changes that were not explicitly requested."
              : "You are a production storyboard image generator. Uploaded visual references are mandatory identity and environment locks, not loose inspiration. Reproduce referenced characters, bodies, costumes, locations, architecture and style exactly; never substitute random characters or random locations.",
          },
          { role: "user", content: userContent },
        ],
        modalities: ["image", "text"],
        stream: false,
      };
      if (safeAspect) {
        reqBody.image_config = { aspect_ratio: safeAspect };
      }
    }

    const resp = await aiFetch("https://ai.gateway.lovable.dev/v1/images/generations", {
      method: "POST",
      headers: { Authorization: `Bearer ${LOVABLE_API_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify(reqBody),
    });

    if (!resp.ok) {
      const t = await resp.text();
      console.error("[canvas-generate-image]", resp.status, t);
      await refund(`gateway_${resp.status}`);
      if (resp.status === 413) return jsonResp({ error: "Reference image too large (max 30MB each). Try smaller references." }, 413);
      return jsonResp({ error: aiGatewayMessage(resp.status, t, "Image generation failed") }, resp.status === 429 ? 429 : 502);
    }

    const data = await resp.json();
    const b64 = data?.data?.[0]?.b64_json;
    const dataUri: string | undefined = b64 ? `data:image/png;base64,${b64}` : data?.choices?.[0]?.message?.images?.[0]?.image_url?.url;
    if (!dataUri || !dataUri.startsWith("data:image/")) {
      console.error("[canvas-generate-image] no image in response", JSON.stringify(data).slice(0, 600));
      await refund("no_image_returned");
      return jsonResp({ error: "The AI returned no image. Please retry." }, 502);
    }

    const m = dataUri.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/);
    if (!m) { await refund("bad_image_data"); return jsonResp({ error: "Bad image data" }, 500); }
    const mimeType = m[1];
    const ext = mimeType.split("/")[1] || "png";
    const bytes = Uint8Array.from(atob(m[2]), (c) => c.charCodeAt(0));

    const filePath = `${folder}/${crypto.randomUUID()}.${ext}`;
    const { error: uploadErr } = await supabase.storage
      .from("ad-videos")
      .upload(filePath, bytes, { contentType: mimeType, upsert: false });
    if (uploadErr) {
      console.error("[canvas-generate-image] upload failed", uploadErr);
      await refund("upload_failed");
      return jsonResp({ error: `Upload failed: ${uploadErr.message}` }, 500);
    }

    const { data: pub } = supabase.storage.from("ad-videos").getPublicUrl(filePath);
    return jsonResp({ url: pub.publicUrl, path: filePath, balance: newBalance, charged: creditCost });
  } catch (err) {
    console.error("[canvas-generate-image] fatal", err);
    return jsonResp({ error: err instanceof Error ? err.message : "Unknown error" }, 500);
  }
});
