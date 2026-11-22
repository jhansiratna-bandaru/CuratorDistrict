import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { aiGatewayMessage } from "../_shared/ai-gateway-error.ts";
import { aiFetch } from "../_shared/ai-fetch.ts";
import { requireStaff } from "../_shared/caller.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

const json = (b: unknown, status = 200) =>
  new Response(JSON.stringify(b), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });

// Given an image and a normalised click point, identify the WHOLE subject under
// that point (entire person / object, not just the pixel), return a tight
// bounding box plus a locking description used by the spatial camera edit.
serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  const caller = await requireStaff(req);
  if (caller instanceof Response) return caller;

  try {
    const LOVABLE_API_KEY = Deno.env.get("LOVABLE_API_KEY");
    if (!LOVABLE_API_KEY) throw new Error("LOVABLE_API_KEY not configured");

    const body = await req.json();
    const imageUrl = String(body?.imageUrl || "").trim();
    const px = Number(body?.point?.x);
    const py = Number(body?.point?.y);
    if (!/^https?:\/\//.test(imageUrl)) return json({ error: "imageUrl required" }, 400);
    const x = Number.isFinite(px) ? Math.min(1, Math.max(0, px)) : 0.5;
    const y = Number.isFinite(py) ? Math.min(1, Math.max(0, py)) : 0.5;

    const system = `You are a vision segmentation assistant for a film VFX tool.
The user clicks one point on a photograph. You must identify the SINGLE COMPLETE SUBJECT that the point falls on —
if the point lands on a person's shirt, the subject is that ENTIRE person head-to-toe (including hair, limbs, held props and worn costume),
not the shirt. If it lands on a car door, the subject is the whole car.
Return a tight axis-aligned bounding box that contains the entire subject.
Respond with STRICT JSON only, no markdown:
{"label":"short name (2-4 words)","description":"60-100 words describing this exact subject: identity, pose, body orientation, face, hair, costume, colours, props, where it sits in the frame and how it is lit","bbox":{"x":0.0,"y":0.0,"width":0.0,"height":0.0}}
bbox values are normalised 0-1 relative to the full image (x,y = top-left corner).`;

    const resp = await aiFetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
      method: "POST",
      headers: { Authorization: `Bearer ${LOVABLE_API_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: "google/gemini-3.8-flash",
        messages: [
          { role: "system", content: system },
          {
            role: "user",
            content: [
              { type: "image_url", image_url: { url: imageUrl } },
              { type: "text", text: `Click point (normalised, origin top-left): x=${x.toFixed(3)}, y=${y.toFixed(3)}. Identify the whole subject at this point and return the JSON.` },
            ],
          },
        ],
        max_tokens: 600,
        stream: false,
      }),
    });

    if (!resp.ok) {
      const t = await resp.text();
      console.error("[analyze-subject-region]", resp.status, t);
      return json({ error: aiGatewayMessage(resp.status, t, "Subject analysis failed") }, resp.status === 429 ? 429 : 502);
    }

    const data = await resp.json();
    const raw = String(data?.choices?.[0]?.message?.content || "").trim();
    const cleaned = raw.replace(/^```(?:json)?/i, "").replace(/```$/, "").trim();
    let parsed: any = null;
    try { parsed = JSON.parse(cleaned); } catch {
      const m = cleaned.match(/\{[\s\S]*\}/);
      if (m) { try { parsed = JSON.parse(m[0]); } catch { /* ignore */ } }
    }
    if (!parsed) return json({ error: "Could not read the subject analysis. Please retry." }, 502);

    const num = (v: any, d: number) => (Number.isFinite(Number(v)) ? Math.min(1, Math.max(0, Number(v))) : d);
    const bb = parsed.bbox || {};
    const bbox = {
      x: num(bb.x, Math.max(0, x - 0.15)),
      y: num(bb.y, Math.max(0, y - 0.25)),
      width: Math.max(0.05, num(bb.width, 0.3)),
      height: Math.max(0.05, num(bb.height, 0.5)),
    };
    bbox.width = Math.min(bbox.width, 1 - bbox.x);
    bbox.height = Math.min(bbox.height, 1 - bbox.y);

    return json({
      label: String(parsed.label || "Subject").slice(0, 60),
      description: String(parsed.description || "").slice(0, 1200),
      bbox,
      point: { x, y },
    });
  } catch (err) {
    console.error("[analyze-subject-region] fatal", err);
    return json({ error: err instanceof Error ? err.message : "Unknown error" }, 500);
  }
});
