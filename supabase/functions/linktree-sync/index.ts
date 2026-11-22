import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { requireAdmin, safePublicUrl } from "../_shared/caller.ts";

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version',
};

interface LinktreeProduct {
  title: string;
  image: string;
  price: number | null;
  originalPrice: number | null;
  affiliateUrl: string;
}

function parseLinktreeProducts(markdown: string): LinktreeProduct[] {
  const products: LinktreeProduct[] = [];
  
  // Match product blocks: [![](image)\\title\\Amazon·$price$originalPrice](url)
  const productRegex = /\[!\[.*?\]\((.*?)\)\\+\s*\\*\s*(.*?)\\+\s*\\*\s*Amazon[·.]?\$?([\d,.]+)(?:\$([\d,.]+))?\]\((.*?)\)/g;
  
  let match;
  while ((match = productRegex.exec(markdown)) !== null) {
    const [, image, title, priceStr, originalPriceStr, url] = match;
    
    const cleanTitle = title.replace(/\\\\/g, '').trim();
    if (!cleanTitle || cleanTitle.length < 5) continue;
    
    const price = priceStr ? parseFloat(priceStr.replace(/,/g, '')) : null;
    const originalPrice = originalPriceStr ? parseFloat(originalPriceStr.replace(/,/g, '')) : null;
    
    // Extract the actual Amazon URL from the redirect
    let affiliateUrl = url;
    const btnUrlMatch = url.match(/btn_url=(.*?)(?:&|$)/);
    if (btnUrlMatch) {
      affiliateUrl = decodeURIComponent(btnUrlMatch[1]);
    }
    
    // Clean image URL
    let cleanImage = image;
    if (cleanImage.includes('?io=true')) {
      cleanImage = cleanImage.split('?')[0];
    }
    
    products.push({
      title: cleanTitle.slice(0, 250),
      image: cleanImage,
      price,
      originalPrice: originalPrice && price && originalPrice > price ? originalPrice : null,
      affiliateUrl,
    });
  }
  
  return products;
}

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  const caller = await requireAdmin(req);
  if (caller instanceof Response) return caller;

  try {
    const { action, linktree_url } = await req.json();
    if (linktree_url && !safePublicUrl(linktree_url)) {
      return new Response(JSON.stringify({ success: false, error: 'Enter a valid public link' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
    }

    if (action === 'preview') {
      // Just scrape and return products for preview
      const apiKey = Deno.env.get('FIRECRAWL_API_KEY');
      if (!apiKey) {
        return new Response(JSON.stringify({ success: false, error: 'Scraping not configured' }),
          { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
      }

      if (!linktree_url) {
        return new Response(JSON.stringify({ success: false, error: 'Linktree URL required' }),
          { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
      }

      console.log('Scraping Linktree:', linktree_url);

      const response = await fetch('https://api.firecrawl.dev/v1/scrape', {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${apiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          url: linktree_url,
          formats: ['markdown'],
          waitFor: 5000,
        }),
      });

      if (!response.ok) {
        const errData = await response.json();
        return new Response(JSON.stringify({ success: false, error: errData.error || 'Scrape failed' }),
          { status: response.status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
      }

      const data = await response.json();
      const markdown = data.data?.markdown || data.markdown || '';
      const products = parseLinktreeProducts(markdown);

      console.log(`Found ${products.length} products from Linktree`);

      return new Response(JSON.stringify({ success: true, products, count: products.length }),
        { headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
    }

    if (action === 'sync') {
      // Scrape and save to DB
      const apiKey = Deno.env.get('FIRECRAWL_API_KEY');
      if (!apiKey) {
        return new Response(JSON.stringify({ success: false, error: 'Scraping not configured' }),
          { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
      }

      const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
      const supabaseKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
      const supabase = createClient(supabaseUrl, supabaseKey);

      // Get saved Linktree URL
      let url = linktree_url;
      if (!url) {
        const { data: setting } = await supabase
          .from('admin_settings')
          .select('value')
          .eq('key', 'linktree_url')
          .single();
        url = setting?.value;
      }

      if (!url) {
        return new Response(JSON.stringify({ success: false, error: 'No Linktree URL configured' }),
          { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
      }

      console.log('Syncing from Linktree:', url);

      const response = await fetch('https://api.firecrawl.dev/v1/scrape', {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${apiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          url,
          formats: ['markdown'],
          waitFor: 5000,
        }),
      });

      if (!response.ok) {
        return new Response(JSON.stringify({ success: false, error: 'Failed to scrape Linktree' }),
          { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
      }

      const data = await response.json();
      const markdown = data.data?.markdown || data.markdown || '';
      const products = parseLinktreeProducts(markdown);

      // Ensure Amazon platform exists
      let { data: amazonPlatform } = await supabase
        .from('platforms')
        .select('id')
        .ilike('name', '%amazon%')
        .single();
      
      if (!amazonPlatform) {
        const { data: newPlatform } = await supabase
          .from('platforms')
          .insert({ name: 'Amazon', website_url: 'https://www.amazon.com', is_active: true })
          .select('id')
          .single();
        amazonPlatform = newPlatform;
      }

      if (!amazonPlatform) {
        return new Response(JSON.stringify({ success: false, error: 'Could not create Amazon platform' }),
          { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
      }

      let added = 0;
      let skipped = 0;

      for (const product of products) {
        try {
          // Check if product already exists by title similarity
          const { data: existing } = await supabase
            .from('products')
            .select('id')
            .ilike('title', `%${product.title.slice(0, 40)}%`)
            .limit(1);

          if (existing && existing.length > 0) {
            // Update listing price
            await supabase
              .from('platform_listings')
              .upsert({
                product_id: existing[0].id,
                platform_id: amazonPlatform.id,
                price: product.price || 0,
                original_price: product.originalPrice,
                affiliate_url: product.affiliateUrl,
                in_stock: true,
              });
            skipped++;
            continue;
          }

          // Create new product
          const { data: newProduct } = await supabase
            .from('products')
            .insert({
              title: product.title,
              image_url: product.image,
              is_featured: true,
              tags: ['Linktree'],
            })
            .select('id')
            .single();

          if (newProduct) {
            await supabase
              .from('platform_listings')
              .insert({
                product_id: newProduct.id,
                platform_id: amazonPlatform.id,
                price: product.price || 0,
                original_price: product.originalPrice,
                affiliate_url: product.affiliateUrl,
                in_stock: true,
              });
            added++;
          }
        } catch (err) {
          console.error('Error saving product:', err);
        }
      }

      console.log(`Sync complete: ${added} added, ${skipped} updated`);

      return new Response(JSON.stringify({ 
        success: true, 
        added, 
        skipped, 
        total: products.length 
      }), { headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
    }

    return new Response(JSON.stringify({ success: false, error: 'Invalid action' }),
      { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });

  } catch (error) {
    console.error('Error:', error);
    return new Response(JSON.stringify({ success: false, error: error instanceof Error ? error.message : 'Unknown error' }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
  }
});
