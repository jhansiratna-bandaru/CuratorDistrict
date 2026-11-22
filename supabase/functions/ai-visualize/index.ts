import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { requireUser, safeFetch } from "../_shared/caller.ts";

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

async function urlToDataUrl(url: string): Promise<string> {
  const r = await safeFetch(url, {
    headers: {
      "User-Agent":
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120 Safari/537.36",
      Accept: "image/*,*/*",
    },
  });
  if (!r.ok) throw new Error(`Could not fetch product image (${r.status})`);
  const buf = new Uint8Array(await r.arrayBuffer());
  const mime = (r.headers.get("content-type") || "image/jpeg").split(";")[0];
  return `data:${mime};base64,${bytesToBase64(buf)}`;
}

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  const caller = await requireUser(req);
  if (caller instanceof Response) return caller;

  try {
    const { mode, product_image_url, user_image, title = "" } = await req.json();
    if (!product_image_url || !user_image) throw new Error("product_image_url and user_image are required");
    if (mode !== "tryon" && mode !== "room") throw new Error("mode must be 'tryon' or 'room'");
    if (!/^data:image\//.test(user_image)) throw new Error("user_image must be a base64 image data URL");

    const LOVABLE_API_KEY = Deno.env.get("LOVABLE_API_KEY");
    if (!LOVABLE_API_KEY) throw new Error("LOVABLE_API_KEY missing");

    const productDataUrl = await urlToDataUrl(product_image_url).catch(() => product_image_url);

    // --- Step 1 (room mode): analyse the room + product so placement is physically correct ---
    let placementPlan = "";
    if (mode === "room") {
      try {
        const planResp = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
          method: "POST",
          headers: { Authorization: `Bearer ${LOVABLE_API_KEY}`, "Content-Type": "application/json" },
          body: JSON.stringify({
            model: "google/gemini-3.8-flash",
            response_format: { type: "json_object" },
            messages: [
              {
                role: "system",
                content:
                  "You are an interior-design placement planner. You are given IMAGE 1 (a real room photo) and IMAGE 2 (a product). Decide where the product physically belongs in that room, obeying gravity and real-world usage. Return JSON only.",
              },
              {
                role: "user",
                content: [
                  {
                    type: "text",
                    text: `Product title: ${title || "unknown home item"}.
Return JSON with these keys:
{
  "product_type": "short description e.g. dining chair, wall art, floor lamp, rug, ceiling light, table decor",
  "support_surface": one of "floor" | "wall" | "ceiling" | "table_top" | "counter" | "shelf" | "bed" | "window",
  "placement_description": "precise spot in THIS room, referencing visible landmarks, e.g. 'on the wooden floor in the empty area left of the grey sofa, facing the camera'",
  "approx_size": "real-world size of the product in cm and how tall it should look relative to a visible reference object in the room",
  "perspective_notes": "camera height, viewing angle and the direction the product must face to match the room's perspective lines",
  "lighting_notes": "direction, warmth and hardness of the room's light, and where the contact shadow must fall",
  "forbidden": "placements that would be physically wrong for this product in this room"
}
Rules: furniture that stands (chairs, sofas, tables, lamps, cabinets, rugs, plants) MUST rest on the floor with visible contact shadows — never floating and never mounted on a wall. Only genuinely wall-mounted items (art, mirrors, wall clocks, wall shelves, sconces, TVs) go on a wall. Only pendant/ceiling fixtures and fans go on the ceiling. Small objects (vases, lamps, decor, appliances) sit on an existing table/counter/shelf surface visible in the photo. Choose an empty area — do not overlap existing furniture.`,
                  },
                  { type: "image_url", image_url: { url: user_image } },
                  { type: "image_url", image_url: { url: productDataUrl } },
                ],
              },
            ],
          }),
        });
        if (planResp.ok) {
          const pj = await planResp.json();
          const raw = pj?.choices?.[0]?.message?.content ?? "";
          const parsed = typeof raw === "string" ? JSON.parse(raw) : raw;
          placementPlan = [
            `Product type: ${parsed.product_type}`,
            `It MUST rest on / be mounted to: ${parsed.support_surface}`,
            `Exact placement: ${parsed.placement_description}`,
            `Scale: ${parsed.approx_size}`,
            `Perspective: ${parsed.perspective_notes}`,
            `Lighting & shadow: ${parsed.lighting_notes}`,
            `Do NOT: ${parsed.forbidden}`,
          ]
            .filter(Boolean)
            .join("\n");
        } else {
          console.error("ai-visualize plan error:", planResp.status, await planResp.text());
        }
      } catch (e) {
        console.error("ai-visualize plan failed, falling back:", e);
      }
    }

    const instruction =
      mode === "tryon"
        ? `Virtual try-on. IMAGE 1 is a photo of a real person. IMAGE 2 is a product (${title || "fashion item"}). Generate a single photorealistic image of the SAME person from IMAGE 1 wearing/using the exact product from IMAGE 2. Preserve the person's face, skin tone, hair, body shape and pose exactly — do not beautify or replace them. Preserve the product's exact colour, pattern, silhouette and branding. Natural lighting and realistic fabric drape and shadows. Full clothing coverage, modest and respectful. No text, no watermarks, no collage.`
        : `Virtual room placement. IMAGE 1 is the real room. IMAGE 2 is the product (${title || "home item"}).
Generate ONE photorealistic photo of that exact same room with the product composited in, following this placement plan EXACTLY:
${placementPlan || "Analyse the room first: identify the floor plane, walls, ceiling and existing furniture. Place the product only on the surface it physically belongs on — standing furniture (chairs, tables, sofas, lamps, rugs, plants) on the FLOOR with contact shadows; only art, mirrors, clocks, wall shelves and TVs on a WALL; only pendants and fans on the CEILING; small decor on an existing table or counter."}

Hard requirements:
- Obey gravity and real-world use: never float the product, never attach floor furniture to a wall or ceiling.
- Match the room's perspective, horizon line and vanishing points; the product's base must sit flush on the chosen surface.
- Realistic real-world scale relative to the room's existing furniture and door/window heights.
- Match the room's light direction, colour temperature and softness; add correct contact shadows and any reflections.
- Place it in free space — do not clip through or cover existing furniture.
- Keep every existing wall, floor, window, furniture piece and colour of the room unchanged.
- Preserve the product's exact shape, proportions, materials, colour and branding from IMAGE 2.
- No text, no watermarks, no collage, no duplicated copies of the product.`;


    const aiResp = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
      method: "POST",
      headers: { Authorization: `Bearer ${LOVABLE_API_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: "google/gemini-3-pro-image",
        messages: [
          {
            role: "user",
            content: [
              { type: "text", text: instruction },
              { type: "image_url", image_url: { url: user_image } },
              { type: "image_url", image_url: { url: productDataUrl } },
            ],
          },
        ],
        modalities: ["image", "text"],
      }),
    });

    if (!aiResp.ok) {
      const t = await aiResp.text();
      console.error("ai-visualize error:", aiResp.status, t);
      const status = aiResp.status === 429 || aiResp.status === 402 ? aiResp.status : 500;
      return new Response(
        JSON.stringify({
          error:
            status === 429
              ? "Too many requests — please try again in a moment."
              : status === 402
                ? "AI credits exhausted. Please try again later."
                : "Could not generate the preview. Please try another photo.",
        }),
        { status, headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    const data = await aiResp.json();
    const dataUrl = data?.choices?.[0]?.message?.images?.[0]?.image_url?.url;
    if (!dataUrl?.startsWith("data:image")) throw new Error("AI did not return an image");

    return new Response(JSON.stringify({ image: dataUrl }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (e) {
    console.error(e);
    return new Response(JSON.stringify({ error: e instanceof Error ? e.message : "Unknown error" }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
