import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const supabase = createClient(supabaseUrl, serviceRoleKey);

  // Verify admin
  const authHeader = req.headers.get("Authorization");
  if (!authHeader) {
    return new Response(JSON.stringify({ error: "Unauthorized" }), { status: 401, headers: corsHeaders });
  }
  const token = authHeader.replace("Bearer ", "");
  const { data: { user }, error: authError } = await supabase.auth.getUser(token);
  if (authError || !user) {
    return new Response(JSON.stringify({ error: "Unauthorized" }), { status: 401, headers: corsHeaders });
  }
  const { data: isAdmin } = await supabase.rpc("has_role", { _user_id: user.id, _role: "admin" });
  if (!isAdmin) {
    // Store owners publish Pinterest through their own store connection, not the
    // platform-wide Pinterest account — answer softly instead of erroring out.
    return new Response(
      JSON.stringify({ success: false, message: "Pinterest is published from your store's connected accounts." }),
      { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  }

  const body = await req.json();
  const { action } = body;

  try {
    if (action === "save_credentials") {
      const { access_token, board_id } = body;
      const settings = [
        { key: "pinterest_access_token", value: access_token },
        { key: "pinterest_board_id", value: board_id || "" },
      ];
      for (const s of settings) {
        await supabase
          .from("admin_settings")
          .upsert({ key: s.key, value: s.value }, { onConflict: "key" });
      }
      return new Response(JSON.stringify({ success: true, message: "Pinterest credentials saved" }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (action === "get_credentials") {
      const { data } = await supabase
        .from("admin_settings")
        .select("key, value")
        .in("key", ["pinterest_access_token", "pinterest_board_id"]);
      const creds: Record<string, string> = {};
      data?.forEach((d: any) => { creds[d.key] = d.value; });
      return new Response(JSON.stringify({ success: true, credentials: creds }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (action === "get_boards") {
      const { data } = await supabase
        .from("admin_settings")
        .select("key, value")
        .eq("key", "pinterest_access_token")
        .maybeSingle();
      
      if (!data?.value) {
        return new Response(JSON.stringify({ success: false, message: "No Pinterest token configured" }), {
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      const res = await fetch("https://api.pinterest.com/v5/boards", {
        headers: { Authorization: `Bearer ${data.value}` },
      });
      const boards = await res.json();

      if (!res.ok) {
        return new Response(JSON.stringify({ success: false, message: boards.message || "Failed to fetch boards" }), {
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      return new Response(JSON.stringify({ success: true, boards: boards.items || [] }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (action === "create_pin") {
      const { product_id } = body;

      const { data: tokenData } = await supabase
        .from("admin_settings")
        .select("key, value")
        .in("key", ["pinterest_access_token", "pinterest_board_id"]);
      const creds: Record<string, string> = {};
      tokenData?.forEach((d: any) => { creds[d.key] = d.value; });

      if (!creds.pinterest_access_token || !creds.pinterest_board_id) {
        return new Response(JSON.stringify({ success: false, message: "Pinterest not configured" }), {
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      // Get product with listing
      const { data: product } = await supabase
        .from("products")
        .select("*, platform_listings(*, platforms(*))")
        .eq("id", product_id)
        .single();

      if (!product) {
        return new Response(JSON.stringify({ success: false, message: "Product not found" }), {
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      const listing = product.platform_listings?.[0];
      const affiliateUrl = listing?.affiliate_url || "";
      // Public Curator District link — never expose raw Amazon affiliate URLs in pins.
      const nisiauraUrl = `https://www.curatordistrict.com/product/${product.id}`;
      const price = Number(listing?.price || 0);
      const originalPrice = Number(listing?.original_price || 0);
      const discount = originalPrice > price && originalPrice > 0
        ? Math.round(((originalPrice - price) / originalPrice) * 100)
        : 0;
      const saveAmt = originalPrice > price ? originalPrice - price : 0;

      // Look up WhatsApp group URL to add to description
      const { data: waRow } = await supabase
        .from("admin_settings")
        .select("value")
        .eq("key", "whatsapp_group_url")
        .maybeSingle();
      const whatsappGroupUrl = waRow?.value || "";

      const affiliateDisclaimer = "Disclosure: As an affiliate, we may earn a commission from qualifying purchases at no extra cost to you.";

      const descLines = [
        discount > 0
          ? `🔥 ${discount}% OFF — Now $${price.toFixed(2)} (was $${originalPrice.toFixed(2)})`
          : `💲 Now $${price.toFixed(2)}`,
        saveAmt > 0 ? `💰 You save $${saveAmt.toFixed(2)}` : "",
        `🛒 Shop on Curator District: ${nisiauraUrl}`,
        "💡 Note: Price may vary on Amazon.",
        whatsappGroupUrl ? `💬 WhatsApp deals: ${whatsappGroupUrl}` : "",
      ].filter(Boolean);
      const coreDesc = descLines.join("\n").substring(0, 380);
      const richDescription = `${coreDesc}\n\n${affiliateDisclaimer}`.substring(0, 480);

      const pinTitle = (discount > 0
        ? `${discount}% OFF — ${product.title} | $${price.toFixed(2)}`
        : `${product.title} — $${price.toFixed(2)}`).substring(0, 100);

      const pinData: any = {
        board_id: creds.pinterest_board_id,
        title: pinTitle,
        description: richDescription,
        link: nisiauraUrl,
      };
      // affiliate kept available if needed in future, but never published
      void affiliateUrl;

      if (product.image_url) {
        pinData.media_source = {
          source_type: "image_url",
          url: product.image_url,
        };
      }

      const res = await fetch("https://api.pinterest.com/v5/pins", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${creds.pinterest_access_token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(pinData),
      });

      const result = await res.json();

      if (!res.ok) {
        return new Response(JSON.stringify({ success: false, message: result.message || "Failed to create pin" }), {
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      return new Response(JSON.stringify({ success: true, pin: result }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (action === "push_all") {
      const { data: tokenData } = await supabase
        .from("admin_settings")
        .select("key, value")
        .in("key", ["pinterest_access_token", "pinterest_board_id"]);
      const creds: Record<string, string> = {};
      tokenData?.forEach((d: any) => { creds[d.key] = d.value; });

      if (!creds.pinterest_access_token || !creds.pinterest_board_id) {
        return new Response(JSON.stringify({ success: false, message: "Pinterest not configured" }), {
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      const { data: products } = await supabase
        .from("products")
        .select("*, platform_listings(*, platforms(*))")
        .limit(50);

      let pushed = 0;
      let failed = 0;
      const errors: string[] = [];

      // Look up WhatsApp group URL once
      const { data: waRow } = await supabase
        .from("admin_settings")
        .select("value")
        .eq("key", "whatsapp_group_url")
        .maybeSingle();
      const whatsappGroupUrl = waRow?.value || "";
      const affiliateDisclaimerBulk = "Disclosure: As an affiliate, we may earn a commission from qualifying purchases at no extra cost to you.";

      for (const product of (products || [])) {
        const listing = product.platform_listings?.[0];
        const affiliateUrl = listing?.affiliate_url || "";
        const nisiauraUrl = `https://www.curatordistrict.com/product/${product.id}`;
        const price = Number(listing?.price || 0);
        const originalPrice = Number(listing?.original_price || 0);
        const discount = originalPrice > price && originalPrice > 0
          ? Math.round(((originalPrice - price) / originalPrice) * 100) : 0;
        const saveAmt = originalPrice > price ? originalPrice - price : 0;

        const descLines = [
          discount > 0
            ? `🔥 ${discount}% OFF — Now $${price.toFixed(2)} (was $${originalPrice.toFixed(2)})`
            : `💲 Now $${price.toFixed(2)}`,
          saveAmt > 0 ? `💰 You save $${saveAmt.toFixed(2)}` : "",
          `🛒 Shop on Curator District: ${nisiauraUrl}`,
          "💡 Note: Price may vary on Amazon.",
          whatsappGroupUrl ? `💬 WhatsApp deals: ${whatsappGroupUrl}` : "",
        ].filter(Boolean);
        void affiliateUrl;

        const pinTitle = (discount > 0
          ? `${discount}% OFF — ${product.title} | $${price.toFixed(2)}`
          : `${product.title} — $${price.toFixed(2)}`).substring(0, 100);

        const pinData: any = {
          board_id: creds.pinterest_board_id,
          title: pinTitle,
          description: `${descLines.join("\n").substring(0, 380)}\n\n${affiliateDisclaimerBulk}`.substring(0, 480),
          link: nisiauraUrl,
        };

        if (product.image_url) {
          pinData.media_source = { source_type: "image_url", url: product.image_url };
        }

        try {
          const res = await fetch("https://api.pinterest.com/v5/pins", {
            method: "POST",
            headers: {
              Authorization: `Bearer ${creds.pinterest_access_token}`,
              "Content-Type": "application/json",
            },
            body: JSON.stringify(pinData),
          });
          if (res.ok) { pushed++; } else { failed++; errors.push(`${product.title}: ${res.status}`); }
        } catch (e: any) {
          failed++;
          errors.push(`${product.title}: ${e.message}`);
        }
        // Rate limit
        await new Promise(r => setTimeout(r, 1000));
      }

      return new Response(JSON.stringify({ success: true, pushed, failed, errors: errors.slice(0, 5) }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    return new Response(JSON.stringify({ error: "Unknown action" }), {
      status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (err: any) {
    return new Response(JSON.stringify({ error: err.message }), {
      status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
