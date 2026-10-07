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
  const { data: isSubadmin } = await supabase.rpc("has_role", { _user_id: user.id, _role: "subadmin" });
  if (!isAdmin && !isSubadmin) {
    return new Response(JSON.stringify({ error: "Forbidden" }), { status: 403, headers: corsHeaders });
  }

  const body = await req.json();
  const { action } = body;

  // Resolve owner tag (subadmin → their tag; admin → admin_settings.amazon_associate_tag)
  let subadminTag: string | null = null;
  if (isSubadmin && !isAdmin) {
    const { data: sp } = await supabase.from("subadmin_profiles").select("amazon_tag").eq("user_id", user.id).maybeSingle();
    subadminTag = sp?.amazon_tag ?? null;
  } else if (isAdmin) {
    const { data: setting } = await supabase.from("admin_settings").select("value").eq("key", "amazon_associate_tag").maybeSingle();
    subadminTag = (setting?.value as string) || null;
  }

  const applyTag = (url: string | null | undefined): string | null => {
    if (!url || !subadminTag) return url ?? null;
    try {
      const u = new URL(url);
      if (!u.hostname.includes("amazon") && !u.hostname.includes("amzn")) return url;
      u.searchParams.set("tag", subadminTag);
      return u.toString();
    } catch { return url; }
  };

  try {
    if (action === "fetch_deals") {
      const { category = "all", marketplace = "amazon.com", limit = 15 } = body;

      const firecrawlKey = Deno.env.get("FIRECRAWL_API_KEY");
      if (!firecrawlKey) {
        return new Response(JSON.stringify({ error: "Firecrawl not configured. Connect Firecrawl in Settings." }), {
          status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      // Build deal-focused search queries
      const dealQueries: Record<string, string> = {
        "all": "best deals today discounts offers",
        "electronics": "electronics deals offers headphones laptops tablets",
        "fashion": "fashion clothing deals offers shoes accessories",
        "home": "home kitchen deals offers appliances furniture",
        "beauty": "beauty skincare deals offers cosmetics",
        "toys": "toys games deals offers kids",
        "sports": "sports fitness deals offers outdoor gym",
        "grocery": "grocery food deals offers organic snacks",
        "books": "books bestsellers deals offers",
        "mobile": "mobile phones smartphones deals offers",
        "computers": "computers laptops accessories deals offers",
        "appliances": "home appliances kitchen deals offers",
      };

      const searchTerm = dealQueries[category] || dealQueries["all"];

      // Use Firecrawl to search for Amazon deals
      const searchResponse = await fetch("https://api.firecrawl.dev/v1/search", {
        method: "POST",
        headers: {
          "Authorization": `Bearer ${firecrawlKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          query: `site:${marketplace} ${searchTerm} sale discount`,
          limit: Math.min(limit, 20),
          scrapeOptions: { formats: ["markdown"] },
        }),
      });

      const searchData = await searchResponse.json();
      if (!searchResponse.ok) {
        console.error("Firecrawl search error:", searchData);
        return new Response(JSON.stringify({ error: searchData.error || "Search failed" }), {
          status: searchResponse.status, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      const isIndia = marketplace.includes("amazon.in");
      const currencySymbol = isIndia ? "₹" : "$";
      const currencyRegex = isIndia ? /₹[\d,]+\.?\d{0,2}/g : /\$[\d,]+\.?\d{0,2}/g;
      const cleanCurrency = isIndia ? /[₹,]/g : /[$,]/g;
      const maxPrice = isIndia ? 10000000 : 100000;

      // Parse results
      const results = (searchData.data || []).map((item: any) => {
        const url = item.url || "";
        const title = item.title || "";
        const description = item.description || "";
        const markdown = item.markdown || "";

        // Extract prices
        let price: number | null = null;
        let originalPrice: number | null = null;
        const priceMatches = markdown.match(currencyRegex) || [];
        const prices = priceMatches
          .map((p: string) => parseFloat(p.replace(cleanCurrency, "")))
          .filter((p: number) => p > 0 && p < maxPrice)
          .sort((a: number, b: number) => a - b);

        if (prices.length >= 2) {
          price = prices[0];
          originalPrice = prices[prices.length - 1];
          if (originalPrice === price) originalPrice = null;
        } else if (prices.length === 1) {
          price = prices[0];
        }

        // Also try the other currency if nothing found
        if (!price) {
          const altRegex = isIndia ? /\$[\d,]+\.?\d{0,2}/g : /₹[\d,]+\.?\d{0,2}/g;
          const altClean = isIndia ? /[$,]/g : /[₹,]/g;
          const altMatches = markdown.match(altRegex) || [];
          const altPrices = altMatches
            .map((p: string) => parseFloat(p.replace(altClean, "")))
            .filter((p: number) => p > 0 && p < maxPrice)
            .sort((a: number, b: number) => a - b);
          if (altPrices.length >= 2) {
            price = altPrices[0];
            originalPrice = altPrices[altPrices.length - 1];
          } else if (altPrices.length === 1) {
            price = altPrices[0];
          }
        }

        // Extract image
        let image: string | null = null;
        const imgMatch = markdown.match(/https:\/\/m\.media-amazon\.com\/images\/I\/[^\s\)\]"]+/);
        if (imgMatch) image = imgMatch[0];

        // Extract rating
        let rating: number | null = null;
        const ratingMatch = markdown.match(/([\d.]+)\s*out of\s*5/i);
        if (ratingMatch) rating = parseFloat(ratingMatch[1]);

        // Compute discount
        let discount: number | null = null;
        if (price && originalPrice && originalPrice > price) {
          discount = Math.round(((originalPrice - price) / originalPrice) * 100);
        }
        // Also try to extract discount from text
        if (!discount) {
          const discountMatch = markdown.match(/(\d{1,2})%\s*off/i) || title.match(/(\d{1,2})%\s*off/i);
          if (discountMatch) discount = parseInt(discountMatch[1]);
        }

        return {
          url,
          title: title.replace(/ - Amazon\.\w+.*$/i, "").replace(/Amazon\.\w+\s*:\s*/i, "").trim(),
          description: description.substring(0, 300),
          price,
          originalPrice,
          image,
          rating,
          discount,
          currencySymbol,
          source: "amazon_global",
        };
      }).filter((r: any) => r.title && r.url.includes("amazon") && r.title.length > 5);

      return new Response(JSON.stringify({ success: true, products: results }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (action === "import") {
      const { products: importProducts } = body;
      if (!importProducts || !Array.isArray(importProducts) || importProducts.length === 0) {
        return new Response(JSON.stringify({ error: "No products to import" }), {
          status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      const { data: categories } = await supabase.from("categories").select("*");

      let { data: amazonPlatform } = await supabase
        .from("platforms").select("*").ilike("name", "%amazon%").limit(1).maybeSingle();
      if (!amazonPlatform) {
        const { data: newP } = await supabase
          .from("platforms").insert({ name: "Amazon", website_url: "https://www.amazon.com", is_active: true }).select().single();
        amazonPlatform = newP;
      }

      let imported = 0;
      let failed = 0;

      const categoryKeywords: Record<string, string[]> = {
        "mobiles": ["phone", "smartphone", "iphone", "samsung", "pixel", "oneplus", "mobile", "case", "screen protector", "otterbox", "spigen", "airpods", "earbuds"],
        "laptops": ["laptop", "notebook", "macbook", "chromebook", "hp latest"],
        "electronics": ["kindle", "charger", "cable", "power bank", "adapter", "usb", "hdmi", "monitor", "tv", "tablet", "smart", "alexa", "echo", "fire stick", "projector", "printer", "router", "led", "lamp", "drone", "thermometer", "battery"],
        "fashion": ["shirt", "dress", "shoe", "jacket", "jeans", "pants", "sweater", "hoodie", "sneaker", "boot", "sandal", "sunglasses", "bag", "handbag", "wallet", "belt", "clothing", "apparel", "hair wax", "soap", "shampoo", "perfume", "beauty", "skincare"],
        "home appliances": ["furniture", "pillow", "blanket", "mattress", "kitchen", "cookware", "appliance", "blender", "mixer", "vacuum", "knife", "faucet", "sink", "air fryer", "coffee maker", "robot vacuum", "roborock"],
        "fitness": ["fitness", "yoga", "gym", "workout", "exercise", "running shoe", "brooks", "vibration", "treadmill", "dumbbell", "under armour"],
        "toys": ["toy", "lego", "game", "puzzle", "doll", "action figure", "play-doh", "toddler", "sensory", "kids"],
        "gaming": ["gaming", "xbox", "playstation", "ps5", "nintendo", "controller", "console"],
        "audio": ["headphone", "earphone", "speaker", "soundbar", "microphone", "audio"],
        "watches": ["watch", "smartwatch", "fitbit", "garmin"],
        "cameras": ["camera", "gopro", "webcam", "tripod", "lens", "dslr"],
        "books": ["book", "novel", "textbook", "paperback", "hardcover", "bestseller"],
      };

      for (const p of importProducts) {
        try {
          let categoryId: string | null = null;
          if (categories && categories.length > 0) {
            const combined = `${(p.title || "").toLowerCase()} ${(p.description || "").toLowerCase()}`;
            for (const cat of categories) {
              const catNameLower = cat.name.toLowerCase();
              if (combined.includes(catNameLower)) { categoryId = cat.id; break; }
              const keywords = categoryKeywords[catNameLower] || [];
              if (keywords.some((kw: string) => combined.includes(kw))) { categoryId = cat.id; break; }
            }
            // Default to Electronics if no match found
            if (!categoryId) {
              const fallback = categories.find((c: any) => c.name.toLowerCase() === "electronics");
              if (fallback) categoryId = fallback.id;
            }
          }

          const { data: product, error: productErr } = await supabase
            .from("products").insert({
              title: p.title,
              short_description: p.description || null,
              image_url: p.image || null,
              category_id: categoryId,
              is_featured: (p.discount || 0) >= 30,
              rating: p.rating || null,
              review_count: p.reviewCount || null,
              tags: p.discount ? ["Global Deal", `${p.discount}% Off`] : ["Global Deal"],
              owner_id: isSubadmin && !isAdmin ? user.id : null,
            }).select().single();
          if (productErr) throw productErr;

          if (amazonPlatform && p.price) {
            await supabase.from("platform_listings").insert({
              product_id: product.id,
              platform_id: amazonPlatform.id,
              price: p.price,
              original_price: p.originalPrice || null,
              affiliate_url: applyTag(p.url) || null,
              in_stock: true,
            });
          }
          imported++;
        } catch (err) {
          console.error("Failed to import:", err);
          failed++;
        }
      }

      return new Response(JSON.stringify({ success: true, imported, failed }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    return new Response(JSON.stringify({ error: "Unknown action" }), {
      status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (err: any) {
    console.error("Error:", err);
    return new Response(JSON.stringify({ error: err.message }), {
      status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
