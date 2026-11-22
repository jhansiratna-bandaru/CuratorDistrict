import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};
const tabs = new Set(["latest", "popular", "wellness", "for_you", "looks", "inspired"]);
const aiCache = new Map<string, { productIds: string[]; expiresAt: number }>();
const requestWindows = new Map<string, { count: number; resetAt: number }>();
const AI_CACHE_MS = 15 * 60 * 1000;
const AI_REQUEST_LIMIT = 8;

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });

const wellnessPattern = /wellness|health|self[- ]?care|skin|beauty|fitness|sleep|supplement|body|massage|organic|yoga/;
const looksPattern = /fashion|style|decor|living|wear|apparel|dress|shirt|pants|shoe|bag|jewelry|watch|beauty|room|kitchen/;
const inspiredPattern = /lifestyle|aesthetic|style|decor|home|living|fashion|beauty|travel|garden|kitchen|accessor|gift/;

const productText = (product: any) =>
  `${product.title || ""} ${(product.tags || []).join(" ")} ${product.categories?.name || ""}`.toLowerCase();

function isRelevant(product: any, tab: string, preferenceTerms: string[], manuallyIncluded: Set<string>) {
  if (manuallyIncluded.has(product.id) || tab === "latest" || tab === "popular" || tab === "for_you") return true;
  const text = productText(product);
  if (tab === "wellness") return wellnessPattern.test(text);
  if (tab === "looks") return looksPattern.test(text);
  if (tab === "inspired") {
    return inspiredPattern.test(text) || preferenceTerms.some((term) => text.includes(term));
  }
  return true;
}

function deterministicRank(
  product: any,
  tab: string,
  clicks: number,
  wishlists: number,
  wishlistIds: Set<string>,
  preferenceTerms: string[],
) {
  const text = productText(product);
  const preferenceScore = preferenceTerms.reduce((score, term) => score + (text.includes(term) ? 14 : 0), 0);
  const ageHours = Number.isFinite(new Date(product.created_at).getTime())
    ? Math.max(0, (Date.now() - new Date(product.created_at).getTime()) / 3_600_000)
    : 10_000;
  const freshness = Math.max(0, 45 - ageHours / 24);
  const engagement = clicks * 4 + wishlists * 6 +
    Number(product.rating || 0) * Math.log10(Number(product.review_count || 0) + 1) * 5;
  const curatorSignal = product.owner_id ? 12 : 0;
  const uniqueSignal = (product.tags || []).some((tag: string) =>
    /new|unique|emerging|limited|curator|artisan|handmade/i.test(tag)) ? 12 : 0;

  if (tab === "latest") return freshness * 4 + curatorSignal + uniqueSignal + engagement * 0.3;
  if (tab === "popular") return engagement + (product.is_featured ? 8 : 0);
  if (tab === "wellness") return engagement + freshness + (wellnessPattern.test(text) ? 35 : 0);
  if (tab === "looks") return engagement * 0.7 + freshness + (looksPattern.test(text) ? 28 : 0);
  if (tab === "inspired") return engagement * 0.8 + freshness * 1.5 + (inspiredPattern.test(text) ? 30 : 0);
  return engagement + preferenceScore + (wishlistIds.has(product.id) ? 35 : 0) + freshness * 0.5;
}

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  try {
    const input = await req.json().catch(() => ({}));
    const tab = String(input?.tab || "latest");
    if (!tabs.has(tab)) return json({ error: "Invalid merchandising tab." }, 400);
    // Personal signals come only from the verified signed-in user, never from
    // the request body, so visitors cannot steer what is sent to the AI.
    const suppliedWishlistIds = new Set<string>();
    let preferences: string[] = [];
    const supabase = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    const authorization = req.headers.get("Authorization");
    if (authorization?.startsWith("Bearer ")) {
      const { data: { user } } = await supabase.auth.getUser(authorization.slice(7));
      if (user) {
        const { data: ownWishlist } = await supabase.from("wishlists").select("product_id").eq("user_id", user.id);
        for (const row of ownWishlist || []) suppliedWishlistIds.add(row.product_id);
        const raw = (user.user_metadata as any)?.preferences || (user.user_metadata as any)?.interests;
        preferences = (Array.isArray(raw) ? raw : [])
          .filter((value: unknown): value is string => typeof value === "string")
          .map((value: string) => value.trim().toLowerCase().slice(0, 40))
          .filter(Boolean)
          .slice(0, 20);
      }
    }

    const [{ data: products, error: productsError }, { data: rules, error: rulesError }] = await Promise.all([
      supabase.from("products").select(
        "id,title,tags,rating,review_count,created_at,owner_id,is_featured,is_hidden,expired_at,categories(name),platform_listings!inner(id,in_stock,platforms(is_active))",
      ).eq("is_hidden", false)
        .or(`expired_at.is.null,expired_at.gt.${new Date().toISOString()}`)
        .order("created_at", { ascending: false })
        .limit(600),
      supabase.from("home_merchandising_rules").select("product_id,action,priority")
        .eq("tab", tab).eq("is_active", true).lte("active_from", new Date().toISOString())
        .or("active_until.is.null,active_until.gt." + new Date().toISOString())
        .order("priority", { ascending: false }),
    ]);
    if (productsError) throw productsError;
    if (rulesError) throw rulesError;
    const candidates = (products || []).filter((p: any) =>
      (p.platform_listings || []).some((l: any) => l.in_stock !== false && l.platforms?.is_active !== false),
    );
    const ids = new Set(candidates.map((p: any) => p.id));
    if (!candidates.length) return json({ productIds: [], featuredProductId: null, source: "deterministic", refreshedAt: new Date().toISOString() });

    const [{ data: clicks }, { data: wishlists }] = await Promise.all([
      supabase.from("affiliate_clicks").select("product_id")
        .gte("clicked_at", new Date(Date.now() - 90 * 86_400_000).toISOString()).not("product_id", "is", null).limit(20_000),
      supabase.from("wishlists").select("product_id").limit(20_000),
    ]);
    const clickCounts = new Map<string, number>();
    const wishlistCounts = new Map<string, number>();
    for (const row of clicks || []) {
      if (ids.has(row.product_id)) clickCounts.set(row.product_id, (clickCounts.get(row.product_id) || 0) + 1);
    }
    for (const row of wishlists || []) {
      if (ids.has(row.product_id)) wishlistCounts.set(row.product_id, (wishlistCounts.get(row.product_id) || 0) + 1);
    }

    const activeRules = (rules || []).filter((r: any) => ids.has(r.product_id));
    const excluded = new Set(activeRules.filter((r: any) => r.action === "exclude" || r.action === "suppress").map((r: any) => r.product_id));
    const pinRank = new Map<string, number>();
    const featureRank = new Map<string, number>();
    const boost = new Map<string, number>();
    for (const rule of activeRules) {
      if (rule.action === "pin") pinRank.set(rule.product_id, Math.max(pinRank.get(rule.product_id) || -1, rule.priority));
      if (rule.action === "feature") featureRank.set(rule.product_id, Math.max(featureRank.get(rule.product_id) || -1, rule.priority));
      if (rule.action === "boost") boost.set(rule.product_id, (boost.get(rule.product_id) || 0) + rule.priority);
    }
    const manuallyIncluded = new Set([...pinRank.keys(), ...featureRank.keys()]);
    const wishlistProducts = candidates.filter((product: any) => suppliedWishlistIds.has(product.id));
    const inferredPreferenceTerms = wishlistProducts.flatMap((product: any) => [
      product.categories?.name,
      ...(product.tags || []),
    ]).filter(Boolean).map((value: string) => value.toLowerCase());
    const preferenceTerms = [...new Set([...preferences, ...inferredPreferenceTerms])].slice(0, 30);
    const usable = candidates.filter((product: any) =>
      !excluded.has(product.id) && isRelevant(product, tab, preferenceTerms, manuallyIncluded));
    let source = "deterministic";
    const fallback = [...usable].sort((a: any, b: any) =>
      (pinRank.has(b.id) ? 1 : 0) - (pinRank.has(a.id) ? 1 : 0) ||
      (pinRank.get(b.id) || -1) - (pinRank.get(a.id) || -1) ||
       (deterministicRank(b, tab, clickCounts.get(b.id) || 0, wishlistCounts.get(b.id) || 0, suppliedWishlistIds, preferenceTerms) + (boost.get(b.id) || 0)) -
       (deterministicRank(a, tab, clickCounts.get(a.id) || 0, wishlistCounts.get(a.id) || 0, suppliedWishlistIds, preferenceTerms) + (boost.get(a.id) || 0)) ||
      new Date(b.created_at).getTime() - new Date(a.created_at).getTime() || a.id.localeCompare(b.id),
    );
    let ordered = fallback;
    const key = Deno.env.get("LOVABLE_API_KEY");
    const clientAddress = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
    const now = Date.now();
    const currentWindow = requestWindows.get(clientAddress);
    const rateWindow = !currentWindow || currentWindow.resetAt <= now
      ? { count: 0, resetAt: now + 10 * 60 * 1000 }
      : currentWindow;
    rateWindow.count += 1;
    requestWindows.set(clientAddress, rateWindow);
    const cacheKey = JSON.stringify({
      tab,
      preferences: preferenceTerms.slice(0, 10),
      catalog: usable.slice(0, 250).map((product: any) => product.id),
    });
    const cached = aiCache.get(cacheKey);
    if (cached && cached.expiresAt > now) {
      const cachedOrder = new Map(cached.productIds.map((id, index) => [id, index]));
      ordered = [...fallback].sort((a: any, b: any) =>
        (cachedOrder.get(a.id) ?? Number.MAX_SAFE_INTEGER) -
        (cachedOrder.get(b.id) ?? Number.MAX_SAFE_INTEGER));
      source = "ai-cache";
    } else if (key && usable.length > 1 && rateWindow.count <= AI_REQUEST_LIMIT) {
      try {
        const response = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
          method: "POST", headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
          body: JSON.stringify({ model: "google/gemini-3.8-flash", messages: [
             { role: "system", content: `Return ONLY JSON: {"productIds":[string]}. Rank only supplied catalog IDs for the requested editorial tab. Never add IDs or invent catalog facts. Latest favors new, curator-owned, unique and emerging items. Popular uses the supplied real engagement score. Wellness selects wellness/self-care. For You uses supplied taste signals. Looks builds complementary cross-category combinations. Inspired creates a cohesive current visual/lifestyle edit.` },
             { role: "user", content: JSON.stringify({ tab, preferences: preferenceTerms, products: usable.slice(0, 250).map((p: any) => ({ id: p.id, title: p.title, tags: p.tags, category: p.categories?.name, engagementScore: (clickCounts.get(p.id) || 0) * 4 + (wishlistCounts.get(p.id) || 0) * 6 })) }) },
          ], response_format: { type: "json_object" } }),
        });
        if (response.ok) {
          const parsed = JSON.parse((await response.json())?.choices?.[0]?.message?.content || "{}");
           const usableIds = new Set(usable.map((product: any) => product.id));
           const aiIds = Array.isArray(parsed.productIds)
             ? [...new Set(parsed.productIds.filter((id: unknown) => typeof id === "string" && usableIds.has(id)))]
            : [];
          const aiSet = new Set(aiIds);
          ordered = [...aiIds.map((id: string) => usable.find((p: any) => p.id === id)).filter(Boolean), ...fallback.filter((p: any) => !aiSet.has(p.id))];
           if (aiIds.length) {
             aiCache.set(cacheKey, { productIds: aiIds, expiresAt: now + AI_CACHE_MS });
             source = "ai";
           }
        }
      } catch { /* deterministic fallback is intentional */ }
    }
    const aiOrder = new Map(ordered.map((product: any, index: number) => [product.id, index]));
    ordered = [...ordered].sort((a: any, b: any) =>
      (pinRank.has(b.id) ? 1 : 0) - (pinRank.has(a.id) ? 1 : 0) ||
      (pinRank.get(b.id) || -1) - (pinRank.get(a.id) || -1) ||
      (featureRank.get(b.id) || -1) - (featureRank.get(a.id) || -1) ||
      (boost.get(b.id) || 0) - (boost.get(a.id) || 0) ||
      (aiOrder.get(a.id) || 0) - (aiOrder.get(b.id) || 0));
    const explicitlyFeatured = [...ordered].filter((product: any) => featureRank.has(product.id))
      .sort((a: any, b: any) => (featureRank.get(b.id) || 0) - (featureRank.get(a.id) || 0))[0];
    const featured = explicitlyFeatured || ordered[0];
    return json({ productIds: ordered.map((p: any) => p.id), featuredProductId: featured?.id || null, source, refreshedAt: new Date().toISOString() });
  } catch (error) {
    console.error(error);
    return json({ error: "Unable to build home merchandising." }, 500);
  }
});