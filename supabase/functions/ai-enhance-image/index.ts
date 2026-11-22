import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.4";
import { requireStaff, safeFetch } from "../_shared/caller.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

type ImagePayload = {
  dataUrl: string;
  mime: string;
  bytes: Uint8Array;
  dimensions?: { width: number; height: number };
};

function bytesToBase64(bytes: Uint8Array): string {
  let bin = "";
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    bin += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(bin);
}

function parseImageDimensions(bytes: Uint8Array, mime: string): { width: number; height: number } | undefined {
  const read32 = (i: number) => (bytes[i] << 24) | (bytes[i + 1] << 16) | (bytes[i + 2] << 8) | bytes[i + 3];

  if (mime.includes("png") && bytes.length > 24) {
    return { width: read32(16), height: read32(20) };
  }

  if (mime.includes("jpeg") || mime.includes("jpg")) {
    let i = 2;
    while (i < bytes.length - 9) {
      if (bytes[i] !== 0xff) { i++; continue; }
      const marker = bytes[i + 1];
      const len = (bytes[i + 2] << 8) + bytes[i + 3];
      if ([0xc0, 0xc1, 0xc2, 0xc3, 0xc5, 0xc6, 0xc7, 0xc9, 0xca, 0xcb, 0xcd, 0xce, 0xcf].includes(marker)) {
        return { width: (bytes[i + 7] << 8) + bytes[i + 8], height: (bytes[i + 5] << 8) + bytes[i + 6] };
      }
      i += Math.max(2, len + 2);
    }
  }

  return undefined;
}

function dataUrlToPayload(dataUrl: string): ImagePayload {
  const m = dataUrl.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/);
  if (!m) throw new Error("Invalid image data");
  const mime = m[1];
  const bytes = Uint8Array.from(atob(m[2]), (c) => c.charCodeAt(0));
  return { dataUrl, mime, bytes, dimensions: parseImageDimensions(bytes, mime) };
}

async function urlToDataUrl(url: string): Promise<ImagePayload> {
  const r = await safeFetch(url, {
    headers: {
      "User-Agent":
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120 Safari/537.36",
      Accept: "image/*,*/*",
    },
  });
  if (!r.ok) throw new Error(`Could not fetch source image (${r.status})`);
  const ct = r.headers.get("content-type") || "image/jpeg";
  const buf = new Uint8Array(await r.arrayBuffer());
  const mime = ct.split(";")[0] || "image/jpeg";
  const b64 = bytesToBase64(buf);
  return { dataUrl: `data:${mime};base64,${b64}`, mime, bytes: buf, dimensions: parseImageDimensions(buf, mime) };
}

function dimensionsAreCompatible(source?: { width: number; height: number }, output?: { width: number; height: number }) {
  if (!source || !output) return true;
  const sourceRatio = source.width / source.height;
  const outputRatio = output.width / output.height;
  return Math.abs(sourceRatio - outputRatio) <= 0.35;
}

function safeSvgFallback(source: ImagePayload, title = "Product image") {
  const sourceRatio = source.dimensions ? source.dimensions.width / source.dimensions.height : 1;
  const imageWidth = sourceRatio >= 1 ? 900 : Math.round(760 * sourceRatio);
  const imageHeight = sourceRatio >= 1 ? Math.round(900 / sourceRatio) : 760;
  const x = Math.round((1080 - imageWidth) / 2);
  const y = Math.round((1080 - imageHeight) / 2);
  const safeTitle = title.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c] || c)).slice(0, 120);
  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="1080" height="1080" viewBox="0 0 1080 1080">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff7ed"/><stop offset="1" stop-color="#ffffff"/></linearGradient>
    <filter id="shadow" x="-20%" y="-20%" width="140%" height="140%"><feDropShadow dx="0" dy="24" stdDeviation="24" flood-color="#9a3412" flood-opacity="0.20"/></filter>
  </defs>
  <rect width="1080" height="1080" fill="url(#bg)"/>
  <circle cx="930" cy="150" r="170" fill="#fed7aa" opacity="0.35"/>
  <circle cx="120" cy="940" r="210" fill="#fde68a" opacity="0.35"/>
  <rect x="90" y="90" width="900" height="900" rx="42" fill="#ffffff" opacity="0.74"/>
  <image href="${source.dataUrl}" x="${x}" y="${y}" width="${imageWidth}" height="${imageHeight}" preserveAspectRatio="xMidYMid meet" filter="url(#shadow)"/>
  <title>${safeTitle}</title>
</svg>`;
}

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  const caller = await requireStaff(req);
  if (caller instanceof Response) return caller;

  try {
    const { image_url, prompt, title = "", description = "", mode = "product" } = await req.json();
    const isLogo = mode === "logo";
    if (!image_url || !prompt) throw new Error("image_url and prompt required");

    const LOVABLE_API_KEY = Deno.env.get("LOVABLE_API_KEY");
    if (!LOVABLE_API_KEY) throw new Error("LOVABLE_API_KEY missing");

    const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
    const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const supabase = createClient(SUPABASE_URL, SERVICE_KEY);

    // Inline the source image as base64 so the model definitely receives it
    // (many Amazon CDN URLs block the AI provider's fetcher, which caused
    // Gemini to hallucinate a brand-new unrelated image).
    let sourcePayload: ImagePayload | null = null;
    let inlineUrl = image_url;
    try {
      sourcePayload = await urlToDataUrl(image_url);
      inlineUrl = sourcePayload.dataUrl;
    } catch (e) {
      console.warn("inline fetch failed, passing raw URL:", (e as Error).message);
    }

    const systemInstruction = isLogo
      ? "You are restoring and upscaling an existing BRAND LOGO image. Reproduce the exact same logo: identical wordmark spelling, identical letterforms, identical symbol, identical colors and proportions. Do not redesign, do not add or remove elements, do not add taglines, shadows, gradients or decoration. Only remove blur, JPEG artifacts and noise, sharpen the edges into crisp clean vector-like shapes, and place it on a plain pure white background with even margins. Never invent a different brand name."
      : "You are editing an existing product photo for an affiliate store. Preserve the exact product shown in the input image: same product type, same count of items, same shape, same colors, same packaging, same visible branding/text where possible. Ignore any user instruction that asks for a different object, model, brand, or product category. Only improve background, lighting, contrast, crop, and e-commerce styling. Keep the same square/product-photo composition unless the source image is not square.";

    const productContext = [title && `Title: ${title}`, description && `Description: ${String(description).slice(0, 600)}`]
      .filter(Boolean)
      .join("\n");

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
                text: isLogo
                  ? `Deblur and upscale the attached brand logo.\n${productContext}\n\nInstruction: ${prompt}\n\nMandatory: keep the exact same logo, same text spelling, same symbol, same colors. Output a high-resolution, razor-sharp version on a plain white background. No redesign, no extra text.`
                  : `Edit the attached source image, not a new product.\n${productContext}\n\nUser style instruction: ${prompt}\n\nMandatory output rules: the main product must remain the exact source product. Do not turn it into glasses, clothing, phones, cosmetics, or any other item unless that is already the source product.`,
              },
              { type: "image_url", image_url: { url: inlineUrl } },
            ],
          },
        ],
        modalities: ["image", "text"],
      }),
    });

    if (!aiResp.ok) {
      const t = await aiResp.text();
      console.error("AI image edit error:", aiResp.status, t);
      const status = aiResp.status === 429 || aiResp.status === 402 ? aiResp.status : 500;
      return new Response(
        JSON.stringify({
          error:
            status === 429 ? "Rate limit" : status === 402 ? "Out of credits" : `AI error: ${t.slice(0, 200)}`,
        }),
        { status, headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }
    const data = await aiResp.json();
    const dataUrl = data?.choices?.[0]?.message?.images?.[0]?.image_url?.url;
    if (!dataUrl?.startsWith("data:image")) throw new Error("AI did not return an image");

    let output = dataUrlToPayload(dataUrl);
    let fallback = false;
    let note = "";

    if (!isLogo && sourcePayload && !dimensionsAreCompatible(sourcePayload.dimensions, output.dimensions)) {
      const svg = safeSvgFallback(sourcePayload, title || "Product image");
      output = {
        dataUrl: `data:image/svg+xml;base64,${bytesToBase64(new TextEncoder().encode(svg))}`,
        mime: "image/svg+xml",
        bytes: new TextEncoder().encode(svg),
        dimensions: { width: 1080, height: 1080 },
      };
      fallback = true;
      note = "AI tried to change the product, so a product-preserving enhanced image was used instead.";
    }

    const mime = output.mime;
    const ext = mime.includes("svg") ? "svg" : (mime.split("/")[1] || "png");
    const bytes = output.bytes;

    const path = `ai-enhanced/${crypto.randomUUID()}.${ext}`;
    const { error: upErr } = await supabase.storage.from("banners").upload(path, bytes, {
      contentType: mime, upsert: false,
    });
    if (upErr) throw upErr;
    const { data: pub } = supabase.storage.from("banners").getPublicUrl(path);

    return new Response(JSON.stringify({ url: pub.publicUrl, fallback, note }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (e) {
    console.error(e);
    return new Response(JSON.stringify({ error: e instanceof Error ? e.message : "Unknown" }), {
      status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
