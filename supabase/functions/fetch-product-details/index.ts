import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { requireStaff, safeFetch } from "../_shared/caller.ts";

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version',
};

type PriceKind = 'deal' | 'original' | 'unknown';

const toValidPrice = (value: unknown): number | null => {
  if (value === null || value === undefined) return null;
  const cleaned = String(value).replace(/[^\d.,]/g, '').replace(/,/g, '');
  if (!cleaned) return null;
  const parsed = Number(cleaned);
  if (!Number.isFinite(parsed)) return null;
  if (parsed <= 0 || parsed > 10_000_000) return null;
  return Number(parsed.toFixed(2));
};

const normalizeAmazonImage = (url: string) =>
  url.replace(/\._[A-Z0-9_,]+_\./, '.');

const sanitizeImageUrl = (raw: string | null | undefined): string | null => {
  if (!raw || typeof raw !== 'string') return null;
  const url = raw.trim();
  if (!/^https?:\/\//i.test(url)) return null;
  if (!/\.(jpg|jpeg|png|webp)(\?|$)/i.test(url)) return null;
  if (/(sprite|icon|logo|favicon|spinner|pixel|avatar|badge|button|arrow|star-|review-)/i.test(url)) return null;
  return url;
};

const isAmazonProductImage = (url: string): boolean => {
  return /(?:m\.media-amazon\.com|images-(?:na|eu)\.ssl-images-amazon\.com)\/images\/I\//i.test(url);
};

const getHighResAmazonUrl = (url: string): string => {
  // Remove size constraints to get full resolution
  return url
    .replace(/\._[A-Z]{2}\d+_\./i, '.')
    .replace(/\._[A-Z0-9_,]+_\./i, '.');
};

const extractAllAmazonImages = (text: string): string[] => {
  // Match all Amazon CDN image URLs
  const regex = /https:\/\/(?:m\.media-amazon\.com|images-(?:na|eu)\.ssl-images-amazon\.com)\/images\/I\/[A-Za-z0-9._%-]+\.(?:jpg|jpeg|png|webp)(?:\?[^\s"')}\]]+)?/gi;
  const matches = Array.from(text.matchAll(regex), (m) => m[0]);
  
  // Normalize to high-res and deduplicate by base filename
  const seen = new Map<string, string>();
  for (const url of matches) {
    const highRes = getHighResAmazonUrl(url);
    // Extract the unique image ID (e.g., "71abc123XYZ")
    const idMatch = highRes.match(/\/images\/I\/([A-Za-z0-9]+)\./);
    const id = idMatch ? idMatch[1] : highRes;
    if (!seen.has(id)) {
      seen.set(id, highRes);
    }
  }
  
  return Array.from(seen.values());
};

// Reject ad/banner/sprite/thumbnail assets that are not the product photo itself
const isLikelyProductPhoto = (url: string): boolean => {
  if (!url) return false;
  if (!isAmazonProductImage(url)) return false;
  // Marketing/banner/ad creative paths
  if (/\/images\/G\/|\/images\/S\/|acsblob|aplus-media|\/gp\/|banner|prime[-_]?day|sponsored/i.test(url)) return false;
  // Tiny thumbnails / swatches (e.g. _US40_, _SS40_, _SR38,50_, _SX38_)
  const size = url.match(/_(?:US|SS|SX|SY|SR|CR|AA)(\d{1,4})/i);
  if (size && Number(size[1]) > 0 && Number(size[1]) < 100) return false;
  // Feature/A+ icons are PNGs; real product photos on Amazon are JPEG
  if (/\.png(\?|$)/i.test(url)) return false;
  return true;

};

// Pull the product's real gallery straight from Amazon's imageBlock / landingImage
const extractAmazonGalleryImages = (html: string): string[] => {
  const out: string[] = [];
  const push = (raw?: string | null) => {
    const clean = sanitizeImageUrl(raw);
    if (clean && isLikelyProductPhoto(clean)) out.push(getHighResAmazonUrl(clean));
  };

  // landingImage: the main product shot
  const landing = html.match(/id="landingImage"[^>]*data-old-hires="([^"]+)"/i)
    || html.match(/id="imgTagWrapperId"[\s\S]{0,200}?data-old-hires="([^"]+)"/i);
  if (landing) push(landing[1]);

  const dynamic = html.match(/id="landingImage"[^>]*data-a-dynamic-image="([^"]+)"/i);
  if (dynamic) {
    const decoded = dynamic[1].replace(/&quot;/g, '"').replace(/&amp;/g, '&');
    for (const m of decoded.matchAll(/"(https:\/\/[^"]+?)"/g)) push(m[1]);
  }

  // colorImages / imageGalleryData blocks (ordered product gallery)
  const blockMatch = html.match(/(?:colorImages|imageGalleryData)['"]?\s*[:=]\s*([\s\S]{0,60000}?)\n/i);
  const block = blockMatch ? blockMatch[1] : '';
  for (const key of ['hiRes', 'mainUrl', 'large']) {
    for (const m of block.matchAll(new RegExp(`"${key}"\\s*:\\s*"(https:[^"]+)"`, 'gi'))) {
      push(m[1].replace(/\\\//g, '/'));
    }
  }

  return Array.from(new Set(out));
};


const scoreImageCandidate = (url: string) => {
  let score = 0;
  if (isAmazonProductImage(url)) score += 30;
  if (/ssl-images-amazon\.com\/images\/I\//i.test(url)) score += 24;
  if (/_AC_|_SL\d+_|_SX\d+_|_SY\d+_/i.test(url)) score += 8;
  if (/\.(jpg|jpeg|webp)(\?|$)/i.test(url)) score += 4;
  score += Math.min(url.length / 30, 6);
  return score;
};

const pickBestImage = (candidates: Array<string | null | undefined>): string => {
  const unique = Array.from(
    new Set(
      candidates
        .map(sanitizeImageUrl)
        .filter((v): v is string => Boolean(v)),
    ),
  );

  if (!unique.length) return '';

  unique.sort((a, b) => scoreImageCandidate(b) - scoreImageCandidate(a));
  return unique[0];
};

const addRegexPriceCandidates = (
  text: string,
  regex: RegExp,
  score: number,
  kind: PriceKind,
  add: (value: number, score: number, kind: PriceKind) => void,
) => {
  let match: RegExpExecArray | null;
  while ((match = regex.exec(text)) !== null) {
    const value = toValidPrice(match[1]);
    if (value) add(value, score, kind);
  }
};

const resolveFinalUrl = async (url: string) => {
  try {
    const response = await safeFetch(url, {
      method: 'GET',
      redirect: 'follow',
      headers: {
        'User-Agent': 'Mozilla/5.0 (compatible; CuratorDistrictBot/1.0)',
      },
    });
    const finalUrl = response.url || url;
    try { response.body?.cancel(); } catch {}
    return finalUrl;
  } catch {
    return url;
  }
};

// Narrow the HTML down to the main product / buy-box region so that prices of
// "similar items", sponsored carousels, accessories and frequently-bought-together
// blocks can never win the vote. This is the #1 cause of wrong prices on Amazon.
const scopeToMainPriceRegion = (html: string): string => {
  if (!html) return '';
  const lower = html.toLowerCase();

  const startMarkers = [
    'id="corepricedisplay',
    'id="coreprice_desktop',
    'id="apex_desktop',
    'id="pricebadging_feature_div',
    'id="centercol',
    'id="ppd',
  ];
  let start = -1;
  for (const m of startMarkers) {
    const i = lower.indexOf(m);
    if (i !== -1) { start = i; break; }
  }
  if (start === -1) return html;

  const endMarkers = [
    'id="similarities_feature_div',
    'id="sims-consolidated',
    'id="sp_detail',
    'id="hqp_feature_div',
    'id="detailbullets',
    'id="customerreviews',
    'id="reviewsmedley',
  ];
  let end = html.length;
  for (const m of endMarkers) {
    const i = lower.indexOf(m, start);
    if (i !== -1 && i < end) end = i;
  }
  // Keep the slice sane — the buy box is normally well under 200k chars.
  return html.slice(start, Math.min(end, start + 200_000));
};

const resolvePrices = (
  markdown: string,
  html: string,
  metadata: Record<string, unknown>,
  aiJson: Record<string, unknown>,
) => {
  const aiPrice = toValidPrice(aiJson.price);
  const aiOriginal = toValidPrice(aiJson.original_price);

  // Only look at the main product region for page-level price markers.
  const mainHtml = scopeToMainPriceRegion(html);
  // Markdown: the buy box is always near the top of the page.
  const mainMarkdown = (markdown || '').slice(0, 6000);

  type Bucket = { value: number; score: number; count: number; dealScore: number; originalScore: number };
  const buckets = new Map<number, Bucket>();

  const addCandidate = (value: number, score: number, kind: PriceKind) => {
    const key = Number(value.toFixed(2));
    const existing = buckets.get(key) || { value: key, score: 0, count: 0, dealScore: 0, originalScore: 0 };
    // Cap how much repetition can inflate a single value — a price repeated in a
    // sponsored strip should not out-vote a high-confidence structured marker.
    existing.score += existing.count >= 3 ? Math.round(score / 4) : score;
    existing.count += 1;
    if (kind === 'deal') existing.dealScore = Math.max(existing.dealScore, score);
    if (kind === 'original') existing.originalScore = Math.max(existing.originalScore, score);
    buckets.set(key, existing);
  };

  // Metadata price tags (og:price:amount, product:price:amount, etc.)
  for (const [key, raw] of Object.entries(metadata)) {
    if (!/price/i.test(key) || /currency|symbol/i.test(key)) continue;
    const parsed = toValidPrice(raw);
    if (!parsed) continue;
    const inferredKind: PriceKind = /original|list|mrp|strike|was/i.test(key) ? 'original' : 'deal';
    addCandidate(parsed, 30, inferredKind);
  }

  // High-confidence labeled prices from the top of the page text
  addRegexPriceCandidates(mainMarkdown, /(?:deal\s*price|our\s*price|sale\s*price|price\s*now)\D{0,24}(?:₹|rs\.?|inr|\$|usd|€|eur|£|gbp)\s*([0-9][0-9,]*(?:\.\d{1,2})?)/gi, 25, 'deal', addCandidate);
  addRegexPriceCandidates(mainMarkdown, /(?:mrp|list\s*price|original\s*price|was\s*price)\D{0,24}(?:₹|rs\.?|inr|\$|usd|€|eur|£|gbp)\s*([0-9][0-9,]*(?:\.\d{1,2})?)/gi, 25, 'original', addCandidate);

  // Amazon-specific structured price markers (main region only)
  addRegexPriceCandidates(mainHtml, /"priceToPay"\s*:\s*\{[^{}]{0,180}?"(?:price|value)"\s*:\s*"?([0-9][0-9,]*(?:\.\d{1,2})?)"?/gi, 60, 'deal', addCandidate);
  addRegexPriceCandidates(mainHtml, /"(?:listPrice|wasPrice|strikePrice|mrp|basisPrice)"\s*:\s*\{[^{}]{0,180}?"(?:price|value)"\s*:\s*"?([0-9][0-9,]*(?:\.\d{1,2})?)"?/gi, 50, 'original', addCandidate);
  addRegexPriceCandidates(mainHtml, /a-text-price[\s\S]{0,120}?a-offscreen[^>]*>\s*(?:₹|rs\.?|inr|\$|usd|€|eur|£|gbp)\s*([0-9][0-9,]*(?:\.\d{1,2})?)/gi, 40, 'original', addCandidate);

  // Amazon "a-offscreen" inside the priceToPay / apex block = the actual selling price
  addRegexPriceCandidates(mainHtml, /(?:priceToPay|apexPriceToPay|reinventPricePriceToPayMargin)[\s\S]{0,300}?a-offscreen[^>]*>\s*(?:₹|rs\.?|inr|\$|usd|€|eur|£|gbp)\s*([0-9][0-9,]*(?:\.\d{1,2})?)/gi, 55, 'deal', addCandidate);

  // Amazon whole (+ optional fraction) pattern — main region only
  const wholeFractionRegex = /a-price-whole[^>]*>\s*([0-9][0-9,]*)\s*(?:[.,]\s*)?<[^>]*>(?:[\s\S]{0,100}?a-price-fraction[^>]*>\s*(\d{2})\s*<)?/gi;
  let wfMatch: RegExpExecArray | null;
  let wfSeen = 0;
  while ((wfMatch = wholeFractionRegex.exec(mainHtml)) !== null) {
    const ctx = mainHtml.slice(Math.max(0, wfMatch.index - 200), wfMatch.index + 260).toLowerCase();
    if (/(cashback|emi|exchange|coupon|bank\s*offer|save\s*extra|per\s*month|shipping|delivery|sponsored)/i.test(ctx)) continue;
    const price = toValidPrice(wfMatch[2] ? `${wfMatch[1]}.${wfMatch[2]}` : wfMatch[1]);
    if (!price) continue;
    // The first a-price-whole in the buy box is the selling price; later ones
    // are variations / add-ons and get progressively less weight.
    addCandidate(price, wfSeen === 0 ? 45 : 10, 'deal');
    wfSeen++;
    if (wfSeen > 4) break;
  }

  // JSON-LD offer price — take only the first couple of occurrences (main offer)
  const jsonLdSlice = html.slice(0, 400_000);
  const jsonLdRegex = /"(?:price|priceAmount|lowPrice)"\s*:\s*"?([0-9][0-9,]*(?:\.\d{1,2})?)"?/gi;
  let ldMatch: RegExpExecArray | null;
  let ldSeen = 0;
  while ((ldMatch = jsonLdRegex.exec(jsonLdSlice)) !== null && ldSeen < 2) {
    const value = toValidPrice(ldMatch[1]);
    if (!value) continue;
    addCandidate(value, 22, 'deal');
    ldSeen++;
  }
  addRegexPriceCandidates(jsonLdSlice, /"highPrice"\s*:\s*"?([0-9][0-9,]*(?:\.\d{1,2})?)"?/gi, 20, 'original', addCandidate);

  const candidates = Array.from(buckets.values());

  if (!candidates.length) {
    return {
      dealPrice: aiPrice ?? null,
      originalPrice: aiPrice && aiOriginal && aiOriginal > aiPrice * 1.01 ? aiOriginal : null,
    };
  }

  const dealPool = candidates.filter((c) => c.dealScore > 0);
  const sortedDeals = (dealPool.length ? dealPool : candidates)
    .sort((a, b) => (b.dealScore - a.dealScore) || (b.score - a.score) || (b.count - a.count));

  const scrapedDeal = sortedDeals[0]?.value ?? null;
  const bestDealScore = sortedDeals[0]?.dealScore ?? 0;

  // Prefer high-confidence structured markup; otherwise fall back to the AI price.
  let dealPrice: number | null;
  if (scrapedDeal && bestDealScore >= 45) {
    dealPrice = scrapedDeal;
    // If the AI and the page disagree wildly, trust the structured markup.
  } else if (aiPrice) {
    dealPrice = aiPrice;
    // Structured markup showing a clearly lower "price to pay" wins (real deal).
    if (scrapedDeal && bestDealScore >= 25 && scrapedDeal < aiPrice * 0.98) dealPrice = scrapedDeal;
  } else {
    dealPrice = scrapedDeal;
  }
  if (!dealPrice) return { dealPrice: null as number | null, originalPrice: null as number | null };

  const originalPool = candidates
    .filter((c) => c.value > dealPrice! * 1.03 && c.value <= dealPrice! * 6 && c.originalScore > 0)
    .sort((a, b) => (b.originalScore - a.originalScore) || (b.score - a.score));
  let originalPrice = originalPool[0]?.value ?? null;

  // AI original wins only when it is a plausible strike price
  if (aiOriginal && aiOriginal > dealPrice * 1.01 && aiOriginal <= dealPrice * 6) {
    if (!originalPrice || (originalPool[0]?.originalScore ?? 0) < 40) originalPrice = aiOriginal;
  }

  // Sanity: never report an absurd discount (>90%) — that's almost always a mismatch.
  if (originalPrice && originalPrice > dealPrice * 10) originalPrice = null;

  return { dealPrice, originalPrice };

};


serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  const caller = await requireStaff(req);
  if (caller instanceof Response) return caller;

  try {
    const { url } = await req.json();
    if (!url) {
      return new Response(JSON.stringify({ success: false, error: 'URL is required' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
    }

    const apiKey = Deno.env.get('FIRECRAWL_API_KEY');
    if (!apiKey) {
      return new Response(JSON.stringify({ success: false, error: 'Scraping not configured' }),
        { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
    }

    let formattedUrl = url.trim();
    if (!formattedUrl.startsWith('http://') && !formattedUrl.startsWith('https://')) {
      formattedUrl = `https://${formattedUrl}`;
    }

    const finalUrl = await resolveFinalUrl(formattedUrl);
    console.log('Fetching product details from:', finalUrl);

    const callScrape = async (payload: Record<string, unknown>) => {
      const response = await fetch('https://api.firecrawl.dev/v1/scrape', {
        method: 'POST',
        headers: { 'Authorization': `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      let body: any = null;
      try { body = await response.json(); } catch { body = { error: 'Scrape failed' }; }
      return { response, body };
    };

    const primaryPayload = {
      url: finalUrl,
      formats: [
        'markdown',
        'html',
        {
          type: 'json',
          prompt: 'Extract ecommerce product details. Return JSON with: title (string), description (string), image (absolute URL of main product image), images (array of all product image URLs), price (number - current deal/sale price), original_price (number|null - MRP/list price), rating (number|null), category (string|null).',
        },
      ],
      onlyMainContent: false,
      waitFor: 7000,
    };

    let { response, body } = await callScrape(primaryPayload);

    if (!response.ok && response.status === 400) {
      console.warn('Primary scrape payload rejected. Retrying with simpler payload.');
      ({ response, body } = await callScrape({ url: finalUrl, formats: ['markdown', 'html'], onlyMainContent: false, waitFor: 7000 }));
    }

    if (!response.ok) {
      return new Response(JSON.stringify({ success: false, error: body?.error || 'Scrape failed' }),
        { status: response.status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
    }

    const data = body;
    const content = data.data || data;
    const markdown = content.markdown || '';
    const html = content.html || '';
    const metadata = (content.metadata || {}) as Record<string, unknown>;
    const aiJson = (content.json && typeof content.json === 'object') ? content.json as Record<string, unknown> : {};
    const textBlob = `${markdown}\n${html}`;

    // Extract title — prefer AI extraction (cleanest), then OG title, then page title
    const rawTitle = (typeof aiJson.title === 'string' && aiJson.title.trim())
      || (metadata.ogTitle as string)
      || (metadata['og:title'] as string)
      || (metadata.title as string)
      || '';
    const title = rawTitle
      .replace(/\s*[-|:]\s*(Amazon\.com|Amazon\.in|Amazon|Flipkart|eBay|Best Buy|Walmart|Buy|Target|Shop).*$/i, '')
      .replace(/^(Amazon\.com|Amazon\.in|Amazon)\s*[:\-|]\s*/i, '')
      .replace(/\s+/g, ' ')
      .trim();

    // Extract description
    const description = (typeof aiJson.description === 'string' && aiJson.description.trim()) || (metadata.description as string) || (metadata.ogDescription as string) || '';

    // 1) Authoritative: the product's own gallery (imageBlock / landingImage)
    const galleryImages = extractAmazonGalleryImages(html);

    // 2) Fallback: every Amazon CDN image on the page (may include ads/banners)
    const amazonImages = extractAllAmazonImages(textBlob).filter(isLikelyProductPhoto);

    // Also get AI-extracted images
    const aiImages: string[] = [];
    if (typeof aiJson.image === 'string' && sanitizeImageUrl(aiJson.image)) {
      aiImages.push(sanitizeImageUrl(aiJson.image)!);
    }
    if (Array.isArray(aiJson.images)) {
      for (const img of aiJson.images) {
        const clean = sanitizeImageUrl(typeof img === 'string' ? img : null);
        if (clean) aiImages.push(clean);
      }
    }

    const ogImage = sanitizeImageUrl((metadata.ogImage as string) || (metadata['og:image'] as string) || (metadata.image as string));

    // Combine: real product gallery first, then og:image, then AI, then loose CDN matches
    const allImageCandidates = [
      ...galleryImages,
      ...(ogImage && isLikelyProductPhoto(ogImage) ? [getHighResAmazonUrl(ogImage)] : []),
      ...aiImages.filter(isLikelyProductPhoto),
      ...amazonImages,
    ].filter((u) => u && u.length > 0);

    // Deduplicate by image ID
    const seenIds = new Set<string>();
    const uniqueImages: string[] = [];
    for (const imgUrl of allImageCandidates) {
      const idMatch = imgUrl.match(/\/images\/I\/([A-Za-z0-9]+)\./);
      const id = idMatch ? idMatch[1] : imgUrl;
      if (!seenIds.has(id)) {
        seenIds.add(id);
        uniqueImages.push(imgUrl);
      }
    }

    // Best image: the product gallery's primary shot wins over anything else
    const bestImage =
      galleryImages[0] ||
      (ogImage && isLikelyProductPhoto(ogImage) ? getHighResAmazonUrl(ogImage) : '') ||
      uniqueImages.find(isAmazonProductImage) ||
      pickBestImage(allImageCandidates) ||
      '';


    const { dealPrice, originalPrice } = resolvePrices(markdown, html, metadata, aiJson);

    // Extract rating
    let rating = toValidPrice(aiJson.rating);
    const ratingMatch = markdown.match(/(\d+\.?\d*)\s*(?:out of 5|\/5|stars?|⭐)/i);
    if (ratingMatch) {
      const r = parseFloat(ratingMatch[1]);
      if (r > 0 && r <= 5) rating = r;
    }

    // Detect category
    let category = typeof aiJson.category === 'string' ? aiJson.category.trim() : '';
    const breadcrumbMatch = markdown.match(/(?:in\s+|›\s*|>\s*)([A-Z][a-z]+(?:\s+[A-Z&][a-z]*)*)/);
    if (!category && breadcrumbMatch) category = breadcrumbMatch[1];
    if (/^(select|all|results?|home)$/i.test(category)) category = '';

    if (/page\s*not\s*found|captcha|robot\s*check|access\s*denied/i.test(title)) {
      return new Response(JSON.stringify({ success: false, error: 'Could not access product page. Please use a full product URL.' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
    }

    console.log('Extracted:', { title: title.slice(0, 50), dealPrice, originalPrice, imageCount: uniqueImages.length, category });

    return new Response(JSON.stringify({
      success: true,
      product: {
        title,
        description: description.slice(0, 500),
        image: bestImage,
        images: uniqueImages.slice(0, 10), // Return up to 10 images
        price: dealPrice,
        original_price: originalPrice && originalPrice > (dealPrice || 0) ? originalPrice : null,
        rating,
        category,
        url: finalUrl,
      },
    }), { headers: { ...corsHeaders, 'Content-Type': 'application/json' } });

  } catch (error) {
    console.error('Error:', error);
    return new Response(JSON.stringify({ success: false, error: error instanceof Error ? error.message : 'Unknown error' }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
  }
});
