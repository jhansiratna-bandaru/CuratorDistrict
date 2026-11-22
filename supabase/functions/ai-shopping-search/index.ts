import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { identifyCaller, sanitizeChatHistory } from "../_shared/caller.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const body = await req.json().catch(() => ({}));
    const rawQuery = typeof body?.query === "string" ? body.query.trim() : "";
    if (rawQuery.length < 2) {
      return json({ error: "Please describe what you're shopping for." }, 400);
    }
    const caller = await identifyCaller(req);
    const signedIn = caller.internal || Boolean(caller.userId);
    // Visitors get shorter queries and no conversation history; their results
    // are cached per query so repeat searches never re-spend AI credits.
    const query = rawQuery.slice(0, signedIn ? 500 : 160);
    const history = signedIn ? sanitizeChatHistory(body?.history, 6, 2000) : [];
    const cacheKey = history.length ? null : `v1:${query.toLowerCase().replace(/\s+/g, " ")}`;

    const LOVABLE_API_KEY = Deno.env.get("LOVABLE_API_KEY");
    if (!LOVABLE_API_KEY) return json({ error: "AI is not configured." }, 500);

    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    );

    if (cacheKey) {
      const { data: hit } = await supabase
        .from("ai_search_cache")
        .select("response, created_at")
        .eq("cache_key", cacheKey)
        .maybeSingle();
      if (hit && Date.now() - new Date(hit.created_at).getTime() < 6 * 60 * 60 * 1000) return json(hit.response);
    }

    // --- Load a compact catalog snapshot -------------------------------------
    const [{ data: products }, { data: collections }, { data: links }, { data: shops }] =
      await Promise.all([
        supabase
          .from("products")
          .select(
            "id, title, short_description, tags, owner_id, categories(name), platform_listings(price, original_price, in_stock, platforms(name))",
          )
          .eq("is_hidden", false)
          .order("created_at", { ascending: false })
          .limit(400),
        supabase
          .from("collections")
          .select("id, name, slug, description, owner_id, cover_url")
          .eq("is_active", true)
          .limit(120),
        supabase.from("product_collections").select("product_id, collection_id").limit(4000),
        supabase.from("subadmin_profiles").select("user_id, shop_name, slug").limit(200),
      ]);

    const shopByOwner = new Map(
      (shops || []).map((s: any) => [s.user_id, { name: s.shop_name, slug: s.slug }]),
    );

    const compactProducts = (products || []).map((p: any) => {
      const listings = (p.platform_listings || []).filter((l: any) => l.in_stock !== false);
      const prices = listings.map((l: any) => Number(l.price)).filter((n: number) => n > 0);
      return {
        id: p.id,
        t: (p.title || "").replace(/^Amazon[\w.]*\s*[:：\-–]\s*/i, "").slice(0, 110),
        d: (p.short_description || "").slice(0, 120),
        c: p.categories?.name || "",
        g: (p.tags || []).slice(0, 5),
        p: prices.length ? Math.min(...prices) : null,
        s: listings.map((l: any) => l.platforms?.name).filter(Boolean).slice(0, 3),
        cur: shopByOwner.get(p.owner_id)?.name || "",
      };
    });

    const countsByCollection = new Map<string, number>();
    for (const l of links || []) {
      countsByCollection.set(l.collection_id, (countsByCollection.get(l.collection_id) || 0) + 1);
    }
    const productIdsByCollection = new Map<string, string[]>();
    for (const l of links || []) {
      const arr = productIdsByCollection.get(l.collection_id) || [];
      if (arr.length < 40) arr.push(l.product_id);
      productIdsByCollection.set(l.collection_id, arr);
    }

    const compactCollections = (collections || []).map((c: any) => ({
      id: c.id,
      n: c.name,
      d: (c.description || "").slice(0, 140),
      count: countsByCollection.get(c.id) || 0,
      cur: shopByOwner.get(c.owner_id)?.name || "",
    }));

    const sys = `You are Curator District' AI shopping advisor. Shoppers describe a NEED, GOAL or LIFE SITUATION (not a product name). You build a curated shopping plan from the catalog you are given.

Rules:
- ONLY use ids that exist in the catalog. Never invent ids, products, collections or prices.
- Build 2-5 plan sections (e.g. "Desk & seating", "Lighting", "Cable & storage") each with 3-8 product ids.
- Respect budgets, styles, retailers or constraints the shopper mentions. If a budget is given, keep the total of your picks under it and say so.
- Recommend 0-4 collections that genuinely fit, each with a short reason ("why we picked it").
- Write in a warm, editorial, confident voice. No marketplace name-dropping in the intro.
- If the catalog has nothing suitable, say so honestly with an empty plan.

Return ONLY minified JSON, no markdown fences, with this exact shape:
{"intro":string,"budgetNote":string,"collections":[{"id":string,"why":string}],"plan":[{"title":string,"why":string,"productIds":[string]}],"followUps":[string]}
followUps = 3 short refinement suggestions the shopper could tap next.`;

    const catalogMsg = `SHOPPER REQUEST: ${query}

COLLECTIONS (id | name | curator | product count | description):
${compactCollections.map((c) => `${c.id} | ${c.n} | ${c.cur} | ${c.count} | ${c.d}`).join("\n") || "(none)"}

PRODUCTS (id | title | price | stores | category | curator | tags):
${compactProducts
  .map((p) => `${p.id} | ${p.t} | ${p.p ?? "?"} | ${p.s.join("/")} | ${p.c} | ${p.cur} | ${p.g.join(",")}`)
  .join("\n") || "(none)"}`;

    const messages: any[] = [{ role: "system", content: sys }];
    for (const h of history) messages.push(h);
    messages.push({ role: "user", content: catalogMsg });

    const resp = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${LOVABLE_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: "google/gemini-3.8-flash",
        messages,
        response_format: { type: "json_object" },
      }),
    });

    if (!resp.ok) {
      const t = await resp.text();
      console.error("AI gateway error", resp.status, t);
      const status = resp.status === 429 || resp.status === 402 ? resp.status : 500;
      return json(
        {
          error:
            status === 429
              ? "Too many requests right now — try again in a moment."
              : status === 402
                ? "AI credits are exhausted."
                : "AI search failed.",
        },
        status,
      );
    }

    const data = await resp.json();
    let raw = data?.choices?.[0]?.message?.content?.trim() || "{}";
    raw = raw.replace(/^```(?:json)?/i, "").replace(/```$/, "").trim();

    let parsed: any;
    try {
      parsed = JSON.parse(raw);
    } catch {
      const m = raw.match(/\{[\s\S]*\}/);
      parsed = m ? JSON.parse(m[0]) : {};
    }

    // --- Validate ids against the catalog ------------------------------------
    const productIds = new Set(compactProducts.map((p) => p.id));
    const collectionIds = new Set(compactCollections.map((c) => c.id));

    const plan = (Array.isArray(parsed.plan) ? parsed.plan : [])
      .map((s: any) => ({
        title: String(s?.title || "Picks").slice(0, 80),
        why: String(s?.why || "").slice(0, 400),
        productIds: (Array.isArray(s?.productIds) ? s.productIds : []).filter((id: string) =>
          productIds.has(id),
        ),
      }))
      .filter((s: any) => s.productIds.length > 0);

    const recCollections = (Array.isArray(parsed.collections) ? parsed.collections : [])
      .filter((c: any) => collectionIds.has(c?.id))
      .slice(0, 4)
      .map((c: any) => {
        const meta = compactCollections.find((x) => x.id === c.id)!;
        const full = (collections || []).find((x: any) => x.id === c.id) as any;
        return {
          id: c.id,
          name: meta.n,
          curator: meta.cur,
          slug: full?.slug || null,
          coverUrl: full?.cover_url || null,
          shopSlug: shopByOwner.get(full?.owner_id)?.slug || null,
          count: meta.count,
          why: String(c?.why || "").slice(0, 300),
          productIds: (productIdsByCollection.get(c.id) || []).filter((id) => productIds.has(id)),
        };
      });

    const result = {
      intro: String(parsed.intro || "").slice(0, 600),
      budgetNote: String(parsed.budgetNote || "").slice(0, 300),
      collections: recCollections,
      plan,
      followUps: (Array.isArray(parsed.followUps) ? parsed.followUps : [])
        .slice(0, 3)
        .map((f: any) => String(f).slice(0, 90)),
    };
    if (cacheKey && (plan.length || recCollections.length)) {
      await supabase.from("ai_search_cache").upsert({ cache_key: cacheKey, response: result, created_at: new Date().toISOString() });
    }
    return json(result);
  } catch (e) {
    console.error(e);
    return json({ error: "AI search failed." }, 500);
  }
});
