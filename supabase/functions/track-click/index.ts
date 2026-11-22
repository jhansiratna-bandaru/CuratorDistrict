import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version',
};

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const { listing_id, product_id, region, country_code, category_name } = await req.json();

    if (!listing_id) {
      return new Response(
        JSON.stringify({ error: 'listing_id is required' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    const supabase = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
    );

    const userAgent = req.headers.get('user-agent') || null;
    const { error: insertError } = await supabase.from('affiliate_clicks').insert({
      listing_id,
      product_id: product_id || null,
      user_agent: userAgent,
      region: region || null,
      country_code: country_code || null,
      category_name: category_name || null,
    });
    if (insertError) console.error('Click not recorded:', insertError.message);

    const { data: listing } = await supabase
      .from('platform_listings')
      .select('affiliate_url')
      .eq('id', listing_id)
      .maybeSingle();

    return new Response(
      JSON.stringify({ url: listing?.affiliate_url || '#' }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  } catch (error) {
    console.error('Click tracking error:', error);
    return new Response(
      JSON.stringify({ error: 'Failed to track click' }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }
});
