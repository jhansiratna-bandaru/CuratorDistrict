import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { requireAdmin } from "../_shared/caller.ts";

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version',
};

interface ScrapedDeal {
  title: string;
  price: number | null;
  originalPrice: number | null;
  url: string;
  image: string | null;
  platform: string;
  rating: number | null;
  description: string;
}

function detectPlatform(url: string): string {
  if (url.includes('amazon.')) return 'Amazon';
  if (url.includes('flipkart.')) return 'Flipkart';
  if (url.includes('ebay.')) return 'eBay';
  if (url.includes('bestbuy.')) return 'Best Buy';
  if (url.includes('walmart.')) return 'Walmart';
  return 'Other';
}

function extractPrice(text: string): number | null {
  const patterns = [
    /[\$₹€£]\s*([\d,]+(?:\.\d{2})?)/g,
    /(?:Rs\.?|INR|USD|Price:?)\s*([\d,]+(?:\.\d{2})?)/gi,
  ];
  const prices: number[] = [];
  for (const pattern of patterns) {
    let match;
    while ((match = pattern.exec(text)) !== null) {
      const price = parseFloat(match[1].replace(/,/g, ''));
      if (price > 1 && price < 10000000) prices.push(price);
    }
  }
  return prices.length > 0 ? prices[0] : null;
}

function extractOriginalPrice(text: string, currentPrice: number | null): number | null {
  const patterns = [
    /(?:M\.R\.P|MRP|List Price|Was|Original|Regular)[:\s]*[\$₹€£]?\s*([\d,]+(?:\.\d{2})?)/gi,
    /~~[\$₹€£]?\s*([\d,]+(?:\.\d{2})?)~~/g,
  ];
  for (const pattern of patterns) {
    const match = pattern.exec(text);
    if (match) {
      const price = parseFloat(match[1].replace(/,/g, ''));
      if (price > 0 && currentPrice && price > currentPrice) return price;
    }
  }
  return null;
}

function extractRating(text: string): number | null {
  const match = text.match(/(\d+\.?\d*)\s*(?:out of 5|\/5|stars?|⭐)/i);
  if (match) {
    const rating = parseFloat(match[1]);
    if (rating > 0 && rating <= 5) return rating;
  }
  return null;
}

function extractImage(result: any): string | null {
  // Try multiple sources for images
  if (result.metadata?.ogImage) return result.metadata.ogImage;
  if (result.metadata?.image) return result.metadata.image;
  if (result.metadata?.['og:image']) return result.metadata['og:image'];
  
  // Try to extract image URLs from markdown/description
  const text = result.markdown || result.description || '';
  const imgMatch = text.match(/!\[.*?\]\((https?:\/\/[^\s)]+\.(jpg|jpeg|png|webp))/i);
  if (imgMatch) return imgMatch[1];
  
  // Try to extract from HTML-style img tags
  const srcMatch = text.match(/src=["'](https?:\/\/[^\s"']+\.(jpg|jpeg|png|webp))/i);
  if (srcMatch) return srcMatch[1];
  
  return null;
}

function isProductPage(url: string, title: string): boolean {
  // Filter out aggregator/category/deal listing pages
  const aggregatorPatterns = [
    /\/deals\/?$/i, /\/sale\/?$/i, /\/top-deals/i, /\/shop\/deals/i,
    /\/promotions/i, /\/goldbox/i, /\/c\//i, /\/l\//i, /\/s\?/i,
    /dealnews\.com/i, /bradsdeals\.com/i, /pcmag\.com\/deals/i,
    /consumerreports\.com/i, /dealgenius\.com/i, /dealsofamerica\.com/i,
    /\/deal-center/i, /\/coupon/i, /slickdeals\.net/i,
  ];
  const titlePatterns = [
    /^all .* deals$/i, /^top deals$/i, /^today'?s deals/i,
    /^electronics deals/i, /^best deals/i, /deals & sales/i,
    /deal center/i, /find the best/i, /^the latest/i, /^the best deals/i,
    /coupon codes/i, /^shop /i,
  ];
  return !aggregatorPatterns.some(p => p.test(url)) && !titlePatterns.some(p => p.test(title));
}

function parseDealFromResult(result: any): ScrapedDeal | null {
  const url = result.url || '';
  const title = result.title || '';
  const markdown = result.markdown || result.description || '';
  const fullText = `${title} ${markdown}`;
  if (!title || !url) return null;

  const platform = detectPlatform(url);
  const price = extractPrice(fullText);
  const originalPrice = extractOriginalPrice(fullText, price);
  const rating = extractRating(fullText);
  const image = extractImage(result);

  const cleanTitle = title
    .replace(/\s*[-|:]\s*(Amazon|Flipkart|eBay|Best Buy|Walmart|Buy|Target|ZDNET|CNET|PCMag).*$/i, '')
    .replace(/\s*\(.*\)\s*$/, '')
    .trim();

  if (!cleanTitle || cleanTitle.length < 5) return null;
  
  // Filter out aggregator pages — only keep actual product pages
  if (!isProductPage(url, cleanTitle)) return null;

  return {
    title: cleanTitle.slice(0, 200),
    price,
    originalPrice: originalPrice || (price ? Math.round(price * 1.15) : null),
    url,
    image,
    platform,
    rating,
    description: (result.description || '').slice(0, 300),
  };
}

// Fast single-query search (no per-platform splitting)
async function quickSearch(apiKey: string, query: string, limit: number = 8): Promise<ScrapedDeal[]> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 15000); // 15s timeout

  try {
    const response = await fetch('https://api.firecrawl.dev/v1/search', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        query: `${query} price buy`,
        limit,
        scrapeOptions: { formats: ['markdown'] },
      }),
      signal: controller.signal,
    });

    clearTimeout(timeout);
    if (!response.ok) return [];
    const data = await response.json();
    return (data.data || []).map(parseDealFromResult).filter((d: any): d is ScrapedDeal => d !== null);
  } catch {
    clearTimeout(timeout);
    return [];
  }
}

// Platform-specific search with timeout
async function platformSearch(apiKey: string, query: string, site: string, limit: number = 3): Promise<ScrapedDeal[]> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 12000);

  try {
    const response = await fetch('https://api.firecrawl.dev/v1/search', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        query: `${query} price ${site}`,
        limit,
        scrapeOptions: { formats: ['markdown'] },
      }),
      signal: controller.signal,
    });

    clearTimeout(timeout);
    if (!response.ok) return [];
    const data = await response.json();
    return (data.data || []).map(parseDealFromResult).filter((d: any): d is ScrapedDeal => d !== null);
  } catch {
    clearTimeout(timeout);
    return [];
  }
}

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  const caller = await requireAdmin(req);
  if (caller instanceof Response) return caller;

  try {
    const { query, platform, mode, saveToDb } = await req.json();

    if (!query) {
      return new Response(
        JSON.stringify({ success: false, error: 'Query is required' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    const apiKey = Deno.env.get('FIRECRAWL_API_KEY');
    if (!apiKey) {
      return new Response(
        JSON.stringify({ success: false, error: 'Firecrawl not configured' }),
        { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    console.log(`Scraping: "${query}" mode=${mode || 'search'}`);

    let deals: ScrapedDeal[] = [];

    if (mode === 'trending') {
      // For trending: single broad search, fast
      deals = await quickSearch(apiKey, query, 10);
      deals = await quickSearch(apiKey, query, 10);
    } else if (platform && platform !== 'all') {
      // Single platform search
      const siteMap: Record<string, string> = {
        amazon: 'site:amazon.com',
        flipkart: 'site:flipkart.com',
        ebay: 'site:ebay.com',
        bestbuy: 'site:bestbuy.com',
        walmart: 'site:walmart.com',
      };
      deals = await platformSearch(apiKey, query, siteMap[platform.toLowerCase()] || '', 5);
    } else {
      // Multi-platform: do ONE broad search (fast) instead of 5 separate ones
      deals = await quickSearch(apiKey, query, 12);
    }

    // Deduplicate
    const uniqueDeals: ScrapedDeal[] = [];
    for (const deal of deals) {
      const isDupe = uniqueDeals.some((d) =>
        d.title.toLowerCase().slice(0, 30) === deal.title.toLowerCase().slice(0, 30) && d.platform === deal.platform
      );
      if (!isDupe) uniqueDeals.push(deal);
    }

    // Save to DB if requested
    if (saveToDb && uniqueDeals.length > 0) {
      const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
      const supabaseKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
      const supabase = createClient(supabaseUrl, supabaseKey);

      for (const deal of uniqueDeals) {
        try {
          const { data: platformRow } = await supabase
            .from('platforms')
            .select('id')
            .eq('name', deal.platform)
            .single();
          if (!platformRow) continue;

          // Check existing
          const { data: existing } = await supabase
            .from('products')
            .select('id')
            .ilike('title', `%${deal.title.slice(0, 40)}%`)
            .limit(1);

          let productId: string;
          if (existing && existing.length > 0) {
            productId = existing[0].id;
            // Update price
            await supabase
              .from('platform_listings')
              .upsert({
                product_id: productId,
                platform_id: platformRow.id,
                price: deal.price || 0,
                original_price: deal.originalPrice,
                affiliate_url: deal.url,
                rating: deal.rating,
                in_stock: true,
              });
          } else {
            const { data: newProduct } = await supabase
              .from('products')
              .insert({
                title: deal.title,
                short_description: deal.description.slice(0, 200),
                image_url: deal.image,
                rating: deal.rating,
                is_featured: true,
              })
              .select('id')
              .single();
            if (!newProduct) continue;
            productId = newProduct.id;

            await supabase
              .from('platform_listings')
              .insert({
                product_id: productId,
                platform_id: platformRow.id,
                price: deal.price || 0,
                original_price: deal.originalPrice,
                affiliate_url: deal.url,
                rating: deal.rating,
                in_stock: true,
              });
          }
        } catch (err) {
          console.error('Save error:', err);
        }
      }
    }

    console.log(`Returning ${uniqueDeals.length} deals`);

    return new Response(
      JSON.stringify({ success: true, deals: uniqueDeals, count: uniqueDeals.length }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  } catch (error) {
    console.error('Error:', error);
    return new Response(
      JSON.stringify({ success: false, error: error instanceof Error ? error.message : 'Unknown error' }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }
});
