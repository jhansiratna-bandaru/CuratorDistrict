// Generate a 5-slide Instagram carousel for a product:
//   slide 1 — product hero (existing image_url)
//   slide 2 — key features (AI text-on-gradient)
//   slide 3 — price drop / discount
//   slide 4 — review highlight
//   slide 5 — CTA + disclaimer
//
// Slides 2-5 are SVG → PNG composed inside this function (no extra deps),
// uploaded to the `ad-videos` bucket (re-used; bucket is public).
// Final URLs are stored in admin_settings as a JSON blob keyed by product
// so subsequent pushes can reuse the carousel without regenerating.
//
// Actions:
//   action=generate { product_id, force? } → returns { slides: string[] }
//   action=get      { product_id }         → returns cached slides
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const json = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });

const BRAND = "Curator District";
const DISCLAIMER = "As an Amazon Associate, we earn from qualifying purchases.";

// 1080x1080 square slides — Instagram's carousel sweet spot.
const W = 1080, H = 1080;

function escapeXml(s: string): string {
  return s.replace(/[<>&'"]/g, (c) =>
    ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", "'": "&apos;", '"': "&quot;" }[c]!));
}

// Word-wrap helper for SVG <text>: returns array of <tspan> lines.
function wrapToTspans(text: string, maxCharsPerLine: number, x: number, dy: number, lineHeight: number): string {
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let cur = "";
  for (const w of words) {
    if ((cur + " " + w).trim().length > maxCharsPerLine) {
      if (cur) lines.push(cur);
      cur = w;
    } else {
      cur = (cur + " " + w).trim();
    }
  }
  if (cur) lines.push(cur);
  return lines.map((line, i) =>
    `<tspan x="${x}" dy="${i === 0 ? dy : lineHeight}">${escapeXml(line)}</tspan>`
  ).join("");
}

// Build an SVG slide. We render as SVG and let Cloudinary-like browsers
// rasterize at view; but for IG we need PNG. We use the open `resvg-wasm`
// via esm.sh so the function stays self-contained.
type SlideSpec = {
  bg: string; // CSS gradient stops (e.g. "#f97316,#fb923c")
  eyebrow?: string;
  title: string;
  body?: string;
  footer?: string;
};

function svgFor(spec: SlideSpec): string {
  const [c1, c2] = spec.bg.split(",");
  const eyebrow = spec.eyebrow
    ? `<text x="80" y="160" font-family="Inter, system-ui, sans-serif" font-size="36" font-weight="700" fill="rgba(255,255,255,0.9)" letter-spacing="6">${escapeXml(spec.eyebrow.toUpperCase())}</text>`
    : "";
  const body = spec.body
    ? `<text x="80" y="650" font-family="Inter, system-ui, sans-serif" font-size="42" font-weight="500" fill="rgba(255,255,255,0.95)">${wrapToTspans(spec.body, 32, 80, 0, 56)}</text>`
    : "";
  const footer = spec.footer
    ? `<text x="80" y="980" font-family="Inter, system-ui, sans-serif" font-size="28" font-weight="600" fill="rgba(255,255,255,0.85)">${wrapToTspans(spec.footer, 56, 80, 0, 36)}</text>`
    : "";
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
  <defs>
    <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="${c1}"/>
      <stop offset="100%" stop-color="${c2}"/>
    </linearGradient>
  </defs>
  <rect width="${W}" height="${H}" fill="url(#g)"/>
  <circle cx="980" cy="120" r="200" fill="rgba(255,255,255,0.08)"/>
  <circle cx="100" cy="${H - 80}" r="160" fill="rgba(255,255,255,0.06)"/>
  ${eyebrow}
  <text x="80" y="380" font-family="Inter, system-ui, sans-serif" font-size="84" font-weight="900" fill="white">${wrapToTspans(spec.title, 22, 80, 0, 96)}</text>
  ${body}
  ${footer}
  <text x="80" y="${H - 30}" font-family="Inter, system-ui, sans-serif" font-size="20" font-weight="500" fill="rgba(255,255,255,0.7)">${escapeXml(BRAND)} · curatordistrict.com</text>
</svg>`;
}

async function svgToPng(svg: string): Promise<Uint8Array> {
  const { Resvg } = await import("https://esm.sh/@resvg/resvg-wasm@2.6.2");
  // initWasm is called automatically by esm.sh build for this version.
  const resvg = new Resvg(svg, { fitTo: { mode: "width", value: W } });
  const pngData = resvg.render().asPng();
  return pngData;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const supabase = createClient(supabaseUrl, serviceRoleKey);

  const authHeader = req.headers.get("Authorization");
  if (!authHeader) return json({ error: "Unauthorized" }, 401);
  const token = authHeader.replace("Bearer ", "");
  const { data: { user }, error: authError } = await supabase.auth.getUser(token);
  if (authError || !user) return json({ error: "Unauthorized" }, 401);
  const { data: isAdmin } = await supabase.rpc("has_role", { _user_id: user.id, _role: "admin" });
  if (!isAdmin) return json({ error: "Forbidden" }, 403);

  const body = await req.json().catch(() => ({} as any));
  const action = body.action || "generate";
  const product_id: string = body.product_id;
  if (!product_id) return json({ success: false, message: "product_id required" }, 400);

  const cacheKey = `ig_carousel_${product_id}`;

  if (action === "get") {
    const { data } = await supabase
      .from("admin_settings")
      .select("value")
      .eq("key", cacheKey)
      .maybeSingle();
    if (data?.value) {
      try { return json({ success: true, slides: JSON.parse(data.value) }); }
      catch { return json({ success: false, message: "corrupt cache" }); }
    }
    return json({ success: true, slides: [] });
  }

  if (action !== "generate") return json({ success: false, message: "unknown action" }, 400);

  // Cache hit?
  if (!body.force) {
    const { data } = await supabase
      .from("admin_settings")
      .select("value")
      .eq("key", cacheKey)
      .maybeSingle();
    if (data?.value) {
      try {
        const slides = JSON.parse(data.value);
        if (Array.isArray(slides) && slides.length === 5) {
          return json({ success: true, cached: true, slides });
        }
      } catch {}
    }
  }

  const { data: product, error } = await supabase
    .from("products")
    .select("*, platform_listings(*)")
    .eq("id", product_id)
    .single();
  if (error || !product) return json({ success: false, message: "product not found" }, 404);

  const listing = product.platform_listings?.[0];
  const price = Number(listing?.price || 0);
  const originalPrice = Number(listing?.original_price || 0);
  const discount = originalPrice > price && originalPrice > 0
    ? Math.round(((originalPrice - price) / originalPrice) * 100)
    : 0;
  const saveAmt = originalPrice > price ? originalPrice - price : 0;
  const title = (product.title || "Amazing deal").substring(0, 70);
  const shortDesc = (product.short_description || "").substring(0, 160);
  const rating = Number(product.rating || 0);
  const reviewCount = Number(product.review_count || 0);

  // Build the 5 slide specs (slide 1 = product hero, served as-is).
  const slide2: SlideSpec = {
    bg: "#f97316,#fb923c",
    eyebrow: "Why you'll love it",
    title: title,
    body: shortDesc || "Premium quality at an unbeatable price.",
  };
  const slide3: SlideSpec = {
    bg: "#1d4ed8,#3b82f6",
    eyebrow: discount > 0 ? "Price Drop" : "Today's Price",
    title: discount > 0 ? `${discount}% OFF` : `$${price.toFixed(2)}`,
    body: discount > 0
      ? `Now only $${price.toFixed(2)}\nWas $${originalPrice.toFixed(2)} — you save $${saveAmt.toFixed(2)}`
      : `Best price right now: $${price.toFixed(2)}`,
  };
  const slide4: SlideSpec = {
    bg: "#9333ea,#c084fc",
    eyebrow: "Loved by shoppers",
    title: rating >= 4 ? `★ ${rating.toFixed(1)} / 5` : "Top rated pick",
    body: reviewCount > 0
      ? `Based on ${reviewCount.toLocaleString()} reviews on Amazon.`
      : "Highly rated by verified Amazon buyers.",
  };
  const slide5: SlideSpec = {
    bg: "#ea580c,#f59e0b",
    eyebrow: "Get yours",
    title: `DM "LINK" or check link in bio 🔗`,
    body: `Tap the link in our bio for the exact product link, or DM us "LINK" and we'll send it over.`,
    footer: DISCLAIMER,
  };

  const slideUrls: string[] = [];

  // Slide 1: use the product image directly.
  if (product.image_url) {
    slideUrls.push(product.image_url);
  }

  for (const [idx, spec] of [slide2, slide3, slide4, slide5].entries()) {
    try {
      const svg = svgFor(spec);
      const png = await svgToPng(svg);
      const fileName = `carousel/${product_id}-${idx + 2}-${Date.now()}.png`;
      const { error: upErr } = await supabase.storage
        .from("ad-videos")
        .upload(fileName, png, { contentType: "image/png", upsert: true });
      if (upErr) {
        console.error("[carousel] upload failed:", upErr);
        return json({ success: false, message: `Storage upload failed: ${upErr.message}` });
      }
      const { data: pub } = supabase.storage.from("ad-videos").getPublicUrl(fileName);
      slideUrls.push(pub.publicUrl);
    } catch (e: any) {
      console.error("[carousel] slide render failed:", e);
      return json({ success: false, message: `Slide render failed: ${e?.message || "unknown"}` });
    }
  }

  // Cache result in admin_settings
  await supabase
    .from("admin_settings")
    .upsert({ key: cacheKey, value: JSON.stringify(slideUrls) }, { onConflict: "key" });

  return json({ success: true, slides: slideUrls });
});
