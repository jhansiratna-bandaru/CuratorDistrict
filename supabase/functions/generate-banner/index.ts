import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.4";
import { requireAdmin, safeFetch } from "../_shared/caller.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

function bytesToBase64(bytes: Uint8Array): string {
  let bin = "";
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    bin += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(bin);
}

async function toDataUrl(url: string): Promise<string> {
  if (url.startsWith("data:image")) return url;
  const r = await safeFetch(url, {
    headers: {
      "User-Agent":
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120 Safari/537.36",
      Accept: "image/*,*/*",
    },
  });
  if (!r.ok) throw new Error(`Could not fetch source image (${r.status})`);
  const mime = (r.headers.get("content-type") || "image/jpeg").split(";")[0];
  const buf = new Uint8Array(await r.arrayBuffer());
  return `data:${mime};base64,${bytesToBase64(buf)}`;
}

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  const caller = await requireAdmin(req);
  if (caller instanceof Response) return caller;

  try {
    const { image_url, prompt = "", title = "" } = await req.json();
    if (!image_url) throw new Error("image_url required");

    const LOVABLE_API_KEY = Deno.env.get("LOVABLE_API_KEY");
    if (!LOVABLE_API_KEY) throw new Error("LOVABLE_API_KEY missing");

    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    );

    const inline = await toDataUrl(image_url);

    const systemInstruction =
      "You compose wide cinematic hero banners for a luxury affiliate storefront. Keep the exact product from the source image (same object, shape, colours, branding). Never replace it with a different product. Output a wide 16:9 landscape banner. The product must sit on the RIGHT third of the frame; the LEFT half must stay a clean, uncluttered, softly gradated dark or neutral surface with no text, no logos and no props, because headline copy is overlaid there. Editorial studio lighting, soft shadows, premium magazine finish. Do not render any text in the image.";

    const aiResp = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
      method: "POST",
      headers: { Authorization: `Bearer ${LOVABLE_API_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: "google/gemini-3-pro-image",
        messages: [
          { role: "system", content: systemInstruction },
          {
            role: "user",
            content: [
              {
                type: "text",
                text: `Turn the attached product photo into a wide 16:9 hero banner.\n${
                  title ? `Banner title context: ${title}\n` : ""
                }Art direction: ${prompt || "editorial studio lighting, warm neutral backdrop, luxury still-life"}\n\nRules: keep the exact source product, place it on the right side, leave the left side clean and empty for text, no text or watermarks in the image.`,
              },
              { type: "image_url", image_url: { url: inline } },
            ],
          },
        ],
        modalities: ["image", "text"],
      }),
    });

    if (!aiResp.ok) {
      const t = await aiResp.text();
      console.error("banner generation error:", aiResp.status, t);
      const status = aiResp.status === 429 || aiResp.status === 402 ? aiResp.status : 500;
      return new Response(
        JSON.stringify({
          error:
            status === 429 ? "Rate limit — try again shortly" : status === 402 ? "Out of credits" : `AI error: ${t.slice(0, 200)}`,
        }),
        { status, headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    const data = await aiResp.json();
    const dataUrl = data?.choices?.[0]?.message?.images?.[0]?.image_url?.url;
    if (!dataUrl?.startsWith("data:image")) throw new Error("AI did not return an image");

    const m = dataUrl.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/);
    if (!m) throw new Error("Invalid AI image payload");
    const mime = m[1];
    const bytes = Uint8Array.from(atob(m[2]), (c) => c.charCodeAt(0));
    const ext = mime.split("/")[1] || "png";

    const path = `ai-banners/${crypto.randomUUID()}.${ext}`;
    const { error: upErr } = await supabase.storage.from("banners").upload(path, bytes, {
      contentType: mime,
      upsert: false,
    });
    if (upErr) throw upErr;
    const { data: pub } = supabase.storage.from("banners").getPublicUrl(path);

    return new Response(JSON.stringify({ url: pub.publicUrl }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (e) {
    console.error(e);
    return new Response(JSON.stringify({ error: e instanceof Error ? e.message : "Unknown" }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
