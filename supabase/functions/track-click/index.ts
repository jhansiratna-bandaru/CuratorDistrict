import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { identifyCaller, serviceClient } from "../_shared/caller.ts";
import { decideClick, jwtRole } from "../_shared/click-filter.ts";

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const { listing_id, product_id, region, country_code, category_name } = await req.json();
    if (!listing_id) return json({ error: "listing_id is required" }, 400);

    const supabase = serviceClient();
    const { data: listing } = await supabase
      .from("platform_listings")
      .select("affiliate_url, product_id, products(owner_id)")
      .eq("id", listing_id)
      .maybeSingle<{ affiliate_url: string | null; product_id: string | null; products: { owner_id: string | null } | null }>();

    // Only look the caller up when they are signed in; signed-out shoppers
    // send the public anon key and need no auth round trip.
    const token = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "").trim();
    const signedIn = !!token && jwtRole(token) === "authenticated";
    const caller = signedIn ? await identifyCaller(req) : null;

    const userAgent = req.headers.get("user-agent");
    const decision = decideClick({
      userAgent,
      userId: caller?.userId ?? null,
      isAdmin: !!caller?.isAdmin,
      productOwnerId: listing?.products?.owner_id ?? null,
    });

    if (decision.count) {
      // No user id, IP or session is stored: just the click, its time and coarse location.
      const { error: insertError } = await supabase.from("affiliate_clicks").insert({
        listing_id,
        product_id: product_id || listing?.product_id || null,
        user_agent: userAgent ? userAgent.slice(0, 300) : null,
        region: region || null,
        country_code: country_code || null,
        category_name: category_name || null,
      });
      if (insertError) console.error("Click not recorded:", insertError.message);
    }

    return json({ url: listing?.affiliate_url || "#", counted: decision.count });
  } catch (error) {
    console.error("Click tracking error:", error);
    return json({ error: "Failed to track click" }, 500);
  }
});
