import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { Resvg, initWasm } from "https://esm.sh/@resvg/resvg-wasm@2.6.2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const SOCIAL_CRAWLER_PATTERN = /(whatsapp|facebookexternalhit|twitterbot|telegrambot|linkedinbot|slackbot|discordbot|skypeuripreview|bot|crawler|preview)/i;
const OG_IMAGE_WIDTH = 800;
const OG_IMAGE_HEIGHT = 420;

const escapeHtml = (value: string) => value
  .replace(/&/g, "&amp;")
  .replace(/</g, "&lt;")
  .replace(/>/g, "&gt;")
  .replace(/"/g, "&quot;")
  .replace(/'/g, "&#39;");

const escapeXml = escapeHtml;

let wasmInited = false;
const ensureWasm = async () => {
  if (wasmInited) return;
  const wasmRes = await fetch("https://esm.sh/@resvg/resvg-wasm@2.6.2/index_bg.wasm");
  await initWasm(await wasmRes.arrayBuffer());
  wasmInited = true;
};

// Load fonts once and reuse — resvg-wasm cannot load system fonts in Deno Deploy
let cachedFonts: Uint8Array[] | null = null;
const loadFonts = async (): Promise<Uint8Array[]> => {
  if (cachedFonts) return cachedFonts;
  const urls = [
    // Regular + Bold + Black weights (Noto Sans covers most Latin text well)
    "https://github.com/google/fonts/raw/main/ofl/notosans/NotoSans%5Bwdth%2Cwght%5D.ttf",
  ];
  const fonts: Uint8Array[] = [];
  for (const u of urls) {
    try {
      const r = await fetch(u);
      if (r.ok) fonts.push(new Uint8Array(await r.arrayBuffer()));
    } catch (_) { /* ignore */ }
  }
  cachedFonts = fonts;
  return fonts;
};

// Fetch a remote image and return base64 data URL (jpeg/png)
const toDataUrl = async (url: string): Promise<string | null> => {
  try {
    const r = await fetch(url, { headers: { "User-Agent": "Mozilla/5.0" } });
    if (!r.ok) return null;
    const ct = r.headers.get("content-type") || "image/jpeg";
    const buf = new Uint8Array(await r.arrayBuffer());
    let b64 = "";
    const chunk = 0x8000;
    for (let i = 0; i < buf.length; i += chunk) {
      b64 += String.fromCharCode(...buf.subarray(i, i + chunk));
    }
    return `data:${ct};base64,${btoa(b64)}`;
  } catch {
    return null;
  }
};

const truncate = (s: string, n: number) => (s.length > n ? s.slice(0, n - 1) + "…" : s);

// Wrap text into multiple lines (rough — based on average char width)
const wrapText = (text: string, maxChars: number, maxLines: number) => {
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let cur = "";
  for (const w of words) {
    if ((cur + " " + w).trim().length > maxChars) {
      if (cur) lines.push(cur);
      cur = w;
      if (lines.length === maxLines) break;
    } else {
      cur = (cur + " " + w).trim();
    }
  }
  if (cur && lines.length < maxLines) lines.push(cur);
  if (lines.length === maxLines && words.length > lines.join(" ").split(/\s+/).length) {
    lines[maxLines - 1] = truncate(lines[maxLines - 1], maxChars);
  }
  return lines;
};

const buildSvg = (opts: {
  title: string;
  imageDataUrl: string | null;
  logoDataUrl: string | null;
  price: number;
  originalPrice: number;
  discount: number;
  currency: string;
}) => {
  const { title, imageDataUrl, logoDataUrl, price, originalPrice, discount, currency } = opts;
  const W = 1200, H = 630;
  const FF = "Noto Sans";

  const titleLines = wrapText(title, 22, 2);
  const priceText = `${currency}${price.toFixed(2)}`;
  const origText = originalPrice > price ? `${currency}${originalPrice.toFixed(2)}` : "";
  const saveAmt = originalPrice > price ? originalPrice - price : 0;
  const saveText = saveAmt > 0 ? `${currency}${saveAmt.toFixed(2)}` : "";

  // ===== Subtle gold particles in the navy background =====
  let particles = "";
  for (let i = 0; i < 60; i++) {
    const cx = Math.round(Math.random() * W);
    const cy = Math.round(Math.random() * H);
    const r = (Math.random() * 2 + 0.5).toFixed(1);
    const op = (Math.random() * 0.25 + 0.05).toFixed(2);
    particles += `<circle cx="${cx}" cy="${cy}" r="${r}" fill="#f4c95d" fill-opacity="${op}" />`;
  }

  // ===== Product image card (left) =====
  const cardX = 60, cardY = 150, cardW = 470, cardH = 420, cardR = 28;
  const imgBlock = imageDataUrl
    ? `<g filter="url(#cardShadow)">
         <rect x="${cardX}" y="${cardY}" width="${cardW}" height="${cardH}" rx="${cardR}" fill="#fdf8ec" />
       </g>
       <clipPath id="imgClip"><rect x="${cardX + 16}" y="${cardY + 16}" width="${cardW - 32}" height="${cardH - 32}" rx="${cardR - 10}" /></clipPath>
       <image x="${cardX + 16}" y="${cardY + 16}" width="${cardW - 32}" height="${cardH - 32}" href="${imageDataUrl}" preserveAspectRatio="xMidYMid meet" clip-path="url(#imgClip)" />
       <rect x="${cardX}" y="${cardY}" width="${cardW}" height="${cardH}" rx="${cardR}" fill="none" stroke="#f4c95d" stroke-width="3" />`
    : `<rect x="${cardX}" y="${cardY}" width="${cardW}" height="${cardH}" rx="${cardR}" fill="#fdf8ec" />
       <text x="${cardX + cardW / 2}" y="${cardY + cardH / 2}" text-anchor="middle" font-family="${FF}" font-size="28" fill="#94a3b8">No image</text>`;

  // ===== Discount badge — circular gold seal at top-left of image card =====
  let badge = "";
  if (discount > 0) {
    const bx = 130, by = 170;
    const points: string[] = [];
    const spikes = 18;
    const rOuter = 76, rInner = 64;
    for (let i = 0; i < spikes * 2; i++) {
      const ang = (Math.PI / spikes) * i - Math.PI / 2;
      const rr = i % 2 === 0 ? rOuter : rInner;
      points.push(`${(bx + Math.cos(ang) * rr).toFixed(1)},${(by + Math.sin(ang) * rr).toFixed(1)}`);
    }
    badge = `
      <g transform="rotate(-14 ${bx} ${by})" filter="url(#tagShadow)">
        <polygon points="${points.join(" ")}" fill="#f4c95d" stroke="#0b1d4d" stroke-width="3" />
        <circle cx="${bx}" cy="${by}" r="56" fill="none" stroke="#0b1d4d" stroke-width="1.5" stroke-dasharray="2 4" />
        <text x="${bx}" y="${by - 4}" text-anchor="middle" font-family="${FF}" font-weight="900" font-size="42" fill="#0b1d4d">${discount}%</text>
        <text x="${bx}" y="${by + 30}" text-anchor="middle" font-family="${FF}" font-weight="900" font-size="20" fill="#0b1d4d" letter-spacing="3">OFF</text>
      </g>`;
  }

  // ===== Title (right column) =====
  const titleSvg = titleLines
    .map((line, i) => `<text x="580" y="${210 + i * 56}" font-family="${FF}" font-weight="800" font-size="46" fill="#fdf8ec">${escapeXml(line)}</text>`)
    .join("");

  // ===== Price block — rounded card with red price + green strikethrough =====
  const tagX = 580, tagY = 340, tagW = 560, tagH = 150, tagR = 18;
  const priceBlock = `
    <g filter="url(#tagShadow)">
      <rect x="${tagX}" y="${tagY}" width="${tagW}" height="${tagH}" rx="${tagR}" fill="#fdf8ec" />
      <rect x="${tagX}" y="${tagY}" width="8" height="${tagH}" rx="4" fill="#f4c95d" />
    </g>
    <text x="${tagX + 32}" y="${tagY + 42}" font-family="${FF}" font-weight="700" font-size="20" fill="#0b1d4d" letter-spacing="4">DEAL PRICE</text>
    <text x="${tagX + 32}" y="${tagY + 118}" font-family="${FF}" font-weight="900" font-size="78" fill="#dc2626">${escapeXml(priceText)}</text>
    ${origText ? `<text x="${tagX + 32 + (priceText.length * 38) + 30}" y="${tagY + 80}" font-family="${FF}" font-weight="600" font-size="30" fill="#94a3b8" text-decoration="line-through">${escapeXml(origText)}</text>` : ""}
    ${origText ? `<text x="${tagX + 32 + (priceText.length * 38) + 30}" y="${tagY + 115}" font-family="${FF}" font-weight="800" font-size="20" fill="#16a34a" letter-spacing="3">BEST PRICE</text>` : ""}
  `;

  // ===== "YOU SAVE" green ribbon =====
  const ribbon = saveText
    ? `<g filter="url(#tagShadow)">
         <path d="M 580 510 L 580 575 L 605 560 L 630 575 L 630 510 Z" fill="#15803d" />
         <rect x="625" y="510" width="${260 + saveText.length * 16}" height="65" fill="#16a34a" />
         <path d="M ${625 + 260 + saveText.length * 16} 510 L ${625 + 260 + saveText.length * 16 + 30} 542 L ${625 + 260 + saveText.length * 16} 575 Z" fill="#15803d" />
         <text x="650" y="540" font-family="${FF}" font-weight="700" font-size="18" fill="#bbf7d0" letter-spacing="3">YOU SAVE</text>
         <text x="650" y="568" font-family="${FF}" font-weight="900" font-size="28" fill="#ffffff">${escapeXml(saveText)}</text>
       </g>`
    : "";

  // ===== Logo (top-left of brand strip) =====
  const logoBlock = logoDataUrl
    ? `<image x="32" y="14" width="62" height="62" href="${logoDataUrl}" preserveAspectRatio="xMidYMid meet" />
       <text x="108" y="46" font-family="${FF}" font-weight="900" font-size="28" fill="#0b1d4d" letter-spacing="3">CURATOR DISTRICT</text>
       <text x="108" y="70" font-family="${FF}" font-weight="700" font-size="13" fill="#0b1d4d" letter-spacing="3" fill-opacity="0.75">SMART COLLECTION · BIG SAVINGS</text>`
    : `<text x="40" y="42" font-family="${FF}" font-weight="900" font-size="30" fill="#0b1d4d" letter-spacing="3">CURATOR DISTRICT</text>
       <text x="40" y="66" font-family="${FF}" font-weight="700" font-size="13" fill="#0b1d4d" letter-spacing="3" fill-opacity="0.75">SMART COLLECTION · BIG SAVINGS</text>`;

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#0b1d4d" />
      <stop offset="55%" stop-color="#1e3a8a" />
      <stop offset="100%" stop-color="#2b4cb3" />
    </linearGradient>
    <linearGradient id="brandStrip" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0%" stop-color="#fdf8ec" />
      <stop offset="100%" stop-color="#f4c95d" />
    </linearGradient>
    <radialGradient id="goldGlow" cx="0.2" cy="0.5" r="0.6">
      <stop offset="0%" stop-color="#f4c95d" stop-opacity="0.30" />
      <stop offset="100%" stop-color="#f4c95d" stop-opacity="0" />
    </radialGradient>
    <filter id="cardShadow" x="-20%" y="-20%" width="140%" height="140%">
      <feGaussianBlur in="SourceAlpha" stdDeviation="14" />
      <feOffset dx="0" dy="10" result="off" />
      <feComponentTransfer><feFuncA type="linear" slope="0.55" /></feComponentTransfer>
      <feMerge><feMergeNode/><feMergeNode in="SourceGraphic"/></feMerge>
    </filter>
    <filter id="tagShadow" x="-10%" y="-30%" width="120%" height="160%">
      <feGaussianBlur in="SourceAlpha" stdDeviation="6" />
      <feOffset dx="0" dy="6" result="off" />
      <feComponentTransfer><feFuncA type="linear" slope="0.35" /></feComponentTransfer>
      <feMerge><feMergeNode/><feMergeNode in="SourceGraphic"/></feMerge>
    </filter>
  </defs>

  <!-- Background -->
  <rect width="${W}" height="${H}" fill="url(#bg)" />
  <rect width="${W}" height="${H}" fill="url(#goldGlow)" />
  ${particles}

  <!-- Decorative gold curves -->
  <path d="M 0 ${H - 90} Q ${W / 2} ${H - 30} ${W} ${H - 100} L ${W} ${H} L 0 ${H} Z" fill="#0b1d4d" />
  <path d="M 0 ${H - 90} Q ${W / 2} ${H - 30} ${W} ${H - 100}" fill="none" stroke="#f4c95d" stroke-width="3" />

  <!-- Top brand strip -->
  <rect x="0" y="0" width="${W}" height="92" fill="url(#brandStrip)" />
  <rect x="0" y="92" width="${W}" height="3" fill="#0b1d4d" />
  ${logoBlock}
  <text x="${W - 40}" y="44" text-anchor="end" font-family="${FF}" font-weight="800" font-size="16" fill="#0b1d4d" letter-spacing="3">EXCLUSIVE DEAL</text>
  <text x="${W - 40}" y="68" text-anchor="end" font-family="${FF}" font-weight="600" font-size="13" fill="#0b1d4d" letter-spacing="2" fill-opacity="0.7">nisiaura.com</text>

  ${imgBlock}
  ${badge}
  ${titleSvg}
  ${priceBlock}
  ${ribbon}

  <!-- CTA pill -->
  <g filter="url(#tagShadow)">
    <rect x="580" y="600" width="320" height="56" rx="28" fill="#f4c95d" />
    <text x="740" y="636" text-anchor="middle" font-family="${FF}" font-weight="900" font-size="22" fill="#0b1d4d" letter-spacing="4">SHOP NOW →</text>
  </g>
</svg>`;
};

const renderPng = async (svg: string): Promise<Uint8Array> => {
  await ensureWasm();
  const fonts = await loadFonts();
  const resvg = new Resvg(svg, {
    // Keep the social preview under WhatsApp's conservative thumbnail limits.
    fitTo: { mode: "width", value: OG_IMAGE_WIDTH },
    font: {
      loadSystemFonts: false,
      fontBuffers: fonts,
      defaultFontFamily: "Noto Sans",
    },
  });
  return resvg.render().asPng();
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  const url = new URL(req.url);
  const productId = url.searchParams.get("id");
  const wantOgImage = url.searchParams.get("og") === "1";

  if (!productId) {
    return new Response("Missing product id", { status: 400 });
  }

  const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
  const supabaseKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const supabase = createClient(supabaseUrl, supabaseKey);

  const { data: product, error: productError } = await supabase
    .from("products")
    .select("id, title, image_url, short_description, updated_at, platform_listings(id, price, original_price, affiliate_url, platforms(name))")
    .eq("id", productId)
    .single();

  if (productError) {
    console.error("share-product product lookup failed", productError);
  }

  if (!product) {
    return new Response("Product not found", { status: 404 });
  }

  const listings = (product as any).platform_listings || [];
  const bestPrice = listings.length > 0
    ? Math.min(...listings.map((l: any) => Number(l.price)))
    : 0;
  const maxOriginal = listings.length > 0
    ? Math.max(...listings.map((l: any) => Number(l.original_price || l.price)))
    : 0;
  const discount = maxOriginal > 0 && bestPrice > 0 && maxOriginal > bestPrice
    ? Math.round(((maxOriginal - bestPrice) / maxOriginal) * 100)
    : 0;

  const title = product.title.replace(/^Amazon[\w.]*\s*[:：\-–]\s*/i, "").trim();
  const image = product.image_url || "";
  const saveAmt = maxOriginal > bestPrice ? maxOriginal - bestPrice : 0;

  // Pick best Amazon affiliate link for direct redirect (URL masking)
  const amazonListing = listings.find((l: any) =>
    /amazon/i.test(l.platforms?.name || l.platform || "") || /amazon|amzn/i.test(l.affiliate_url || ""),
  ) || listings.slice().sort((a: any, b: any) => Number(a.price) - Number(b.price))[0];
  const amazonUrl = amazonListing?.affiliate_url || "";

  // Rich caption used as og:description (shown in WhatsApp / FB / Twitter previews)
  const captionLines = [
    discount > 0 ? `🔥 ${discount}% OFF — Now $${bestPrice.toFixed(2)}` : `💥 Now $${bestPrice.toFixed(2)}`,
    saveAmt > 0 ? `💰 You save $${saveAmt.toFixed(2)} (was $${maxOriginal.toFixed(2)})` : "",
    product.short_description ? `✨ ${product.short_description}` : "",
    "🛒 Tap to grab the deal on Curator District",
  ].filter(Boolean);
  const description = captionLines.join("\n");

  const siteUrl = "https://www.curatordistrict.com";
  const productPageUrl = `${siteUrl}/product/${productId}`;
  const previewVersion = url.searchParams.get("v") || "2";
  const sharePageUrl = `${supabaseUrl}/functions/v1/share-product?id=${encodeURIComponent(productId)}&v=${encodeURIComponent(previewVersion)}`;
  const generatedOgImageUrl = `${sharePageUrl}&og=1`;
  const productImageUrl = image
    ? (image.startsWith("http") ? image : `${siteUrl}${image.startsWith("/") ? image : `/${image}`}`)
    : "";
  // Use the generated 1200x630 PNG so og:image dimensions match (WhatsApp
  // rejects previews when declared and actual dimensions disagree).
  const ogImageUrl = generatedOgImageUrl;

  // === Composed OG image branch ===
  if (wantOgImage) {
    try {
      const logoUrl = `${supabaseUrl}/storage/v1/object/public/banners/nisiaura-logo.png`;
      const [imgData, logoData] = await Promise.all([
        image ? toDataUrl(image) : Promise.resolve(null),
        toDataUrl(logoUrl),
      ]);
      const svg = buildSvg({
        title,
        imageDataUrl: imgData,
        logoDataUrl: logoData,
        price: bestPrice,
        originalPrice: maxOriginal,
        discount,
        currency: "$",
      });
      const png = await renderPng(svg);
      return new Response(png, {
        headers: {
          ...corsHeaders,
          "Content-Type": "image/png",
          "Content-Disposition": `inline; filename="nisiaura-${productId}.png"`,
          "Cache-Control": "public, max-age=86400",
        },
      });
    } catch (e) {
      if (image) return Response.redirect(image, 302);
      return new Response("Image render failed", { status: 500 });
    }
  }

  const userAgent = req.headers.get("user-agent") || "";
  const isSocialCrawler = SOCIAL_CRAWLER_PATTERN.test(userAgent);

  // Real users: redirect straight to Amazon affiliate URL (URL masking).
  // Fire-and-forget click tracking via the track-click edge function.
  if (!isSocialCrawler) {
    const target = amazonUrl || productPageUrl;
    if (amazonListing?.id) {
      // best-effort, don't await — keep redirect snappy
      fetch(`${supabaseUrl}/functions/v1/track-click`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${supabaseKey}` },
        body: JSON.stringify({ listing_id: amazonListing.id, product_id: productId }),
      }).catch(() => {});
    }
    return Response.redirect(target, 302);
  }

  const ogTitle = discount > 0
    ? `${discount}% OFF - $${bestPrice} | ${title}`
    : `$${bestPrice} | ${title}`;

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <meta property="og:type" content="product" />
  <meta property="og:title" content="${escapeHtml(ogTitle)}" />
  <meta property="og:description" content="${escapeHtml(description)}" />
  <meta property="og:image" content="${escapeHtml(ogImageUrl)}" />
  <meta property="og:image:secure_url" content="${escapeHtml(ogImageUrl)}" />
  <meta property="og:image:width" content="${OG_IMAGE_WIDTH}" />
  <meta property="og:image:height" content="${OG_IMAGE_HEIGHT}" />
  <meta property="og:image:alt" content="${escapeHtml(title)} — $${bestPrice}" />
  ${productImageUrl ? `<meta property="og:image" content="${escapeHtml(generatedOgImageUrl)}" />` : ""}
  <meta property="og:url" content="${escapeHtml(sharePageUrl)}" />
  <meta property="og:site_name" content="Curator District" />
  <link rel="image_src" href="${escapeHtml(ogImageUrl)}" />
  <meta name="twitter:card" content="summary_large_image" />
  <meta name="twitter:title" content="${escapeHtml(ogTitle)}" />
  <meta name="twitter:description" content="${escapeHtml(description)}" />
  <meta name="twitter:image" content="${escapeHtml(ogImageUrl)}" />
  <title>${escapeHtml(ogTitle)}</title>
</head>
<body>
  <p>${escapeHtml(title)}</p>
</body>
</html>`;

  return new Response(html, {
    headers: {
      ...corsHeaders,
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "public, max-age=3600",
    },
  });
});

