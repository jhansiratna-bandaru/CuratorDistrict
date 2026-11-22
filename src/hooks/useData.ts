// React Query hooks for fetching data from the database (DB-only, no external scraping)

import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { useWishlist } from "@/hooks/useWishlist";
import { marketTabIds, type MarketTab, type MerchandisingContext } from "@/lib/homeMarketplace";
import { groupPrintifyProducts } from '@/lib/printifyGroups';

// Fetch all products with their best listing info
export const useProducts = () => {
  return useQuery({
    queryKey: ["products"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("products")
        .select(`
          *,
          categories(name, icon),
          brands(name, slug, logo_url),
          platform_listings(
            *,
            platforms(name, website_url, is_active)
          )
        `)
        .order("created_at", { ascending: false });

      if (error) throw error;
      return groupPrintifyProducts(data || []);
    },
  });
};

export const useHomeSpotlight = () => {
  return useQuery({
    queryKey: ["admin-settings", "home-spotlight-product-id"],
    queryFn: async () => {
      const { data: settings, error } = await supabase
        .from("admin_settings")
        .select("key, value")
        .in("key", ["home_spotlight_product_id", "home_spotlight_resolver_enabled"]);
      if (error) throw error;
      const enabled = settings?.some(
        (row) => row.key === "home_spotlight_resolver_enabled" && row.value === "true",
      );
      if (enabled) {
        const { data: resolved, error: resolveError } = await (supabase.rpc as any)("resolve_home_spotlight");
        if (resolveError) throw resolveError;
        return (resolved as string | null) || null;
      }
      return settings?.find((row) => row.key === "home_spotlight_product_id")?.value || null;
    },
    staleTime: 5 * 60 * 1000,
    refetchInterval: 12 * 60 * 60 * 1000,
  });
};

/**
 * Fetches optional server merchandising. The catalog remains the source of truth:
 * callers hydrate returned IDs against their already loaded ProcessedProduct list.
 */
export const useHomeMerchandising = (activeTab: MarketTab) => {
  const { user } = useAuth();
  const { ids } = useWishlist();
  const wishlistIds = user ? Array.from(ids) : [];
  const rawPreferences = user?.user_metadata?.preferences || user?.user_metadata?.interests;
  const preferences = user
    ? (Array.isArray(rawPreferences) ? rawPreferences : [])
    : [];

  return useQuery({
    queryKey: ["home-merchandising", activeTab, wishlistIds, preferences],
    queryFn: async (): Promise<MerchandisingContext> => {
      const { data, error } = await supabase.functions.invoke("home-merchandising", {
        body: { tab: marketTabIds[activeTab], wishlistIds, preferences },
      });
      if (error) {
        const { data: rules, error: rulesError } = await (supabase.rpc as any)(
          "get_active_home_merchandising_rules",
          { _tab: marketTabIds[activeTab] },
        );
        if (rulesError) throw error;
        const activeRules = (rules || []) as { product_id: string; action: string; priority: number }[];
        const byPriority = [...activeRules].sort((a, b) => b.priority - a.priority);
        return {
          excludedIds: byPriority.filter((rule) => rule.action === "exclude" || rule.action === "suppress").map((rule) => rule.product_id),
          pinnedIds: byPriority.filter((rule) => rule.action === "pin").map((rule) => rule.product_id),
          boosts: Object.fromEntries(
            byPriority
              .filter((rule) => rule.action === "boost")
              .map((rule) => [rule.product_id, rule.priority]),
          ),
          featuredId: byPriority.find((rule) => rule.action === "feature")?.product_id || null,
          wishlistIds,
          preferences,
        };
      }
      const payload = (data || {}) as any;
      return {
        orderedIds: payload.orderedIds || payload.orderedProductIds || payload.ordered_product_ids || payload.productIds || [],
        featuredId: payload.featuredId || payload.featuredProductId || payload.featured_product_id ||
          (Array.isArray(payload.featuredProductIds) ? payload.featuredProductIds[0] : null) || null,
        wishlistIds,
        preferences,
      };
    },
    // A failed or unavailable function is intentionally non-fatal; the component
    // always computes the same deterministic local ranking.
    retry: false,
    staleTime: 5 * 60_000,
    refetchInterval: 15 * 60_000,
    refetchOnWindowFocus: true,
  });
};

// Fetch featured products
export const useFeaturedProducts = () => {
  return useQuery({
    queryKey: ["products", "featured"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("products")
        .select(`
          *,
          categories(name, icon),
          brands(name, slug, logo_url),
          platform_listings(
            *,
            platforms(name, website_url)
          )
        `)
        .eq("is_featured", true)
        .order("created_at", { ascending: false });

      if (error) throw error;
      return data || [];
    },
  });
};

// Fetch a single product by ID
export const useProduct = (idOrSlug: string) => {
  return useQuery({
    queryKey: ["product", idOrSlug],
    queryFn: async () => {
      const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(idOrSlug);
      const select = `
          *,
          categories(name, icon),
          brands(name, slug, logo_url),
          platform_listings(
            *,
            platforms(name, website_url)
          )
        `;
      const query = supabase.from("products").select(select);
      const { data, error } = await (isUuid
        ? query.eq("id", idOrSlug).maybeSingle()
        : query.ilike("slug", idOrSlug).maybeSingle());

      if (error) throw error;
      if (data?.pod_provider === 'printify' && data.pod_account_id && data.pod_external_product_id) {
        const { data: variants, error: variantError } = await supabase.from('products').select(select)
          .eq('pod_account_id', data.pod_account_id).eq('pod_external_product_id', data.pod_external_product_id)
          .order('created_at', { ascending: false });
        if (variantError) throw variantError;
        return groupPrintifyProducts(variants ?? [data])[0] ?? data;
      }
      return data;
    },
    enabled: !!idOrSlug,
  });
};

// Fetch price history for a product's listings
export const usePriceHistory = (productId: string) => {
  return useQuery({
    queryKey: ["price-history", productId],
    queryFn: async () => {
      const { data: listings } = await supabase
        .from("platform_listings")
        .select("id")
        .eq("product_id", productId);

      if (!listings?.length) return [];

      const listingIds = listings.map((l) => l.id);
      const { data, error } = await supabase
        .from("price_history")
        .select("*")
        .in("listing_id", listingIds)
        .order("recorded_at", { ascending: true });

      if (error) throw error;
      return data || [];
    },
    enabled: !!productId,
  });
};

// Fetch all categories
export const useCategories = () => {
  return useQuery({
    queryKey: ["categories"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("categories")
        .select("*")
        .order("name");

      if (error) throw error;
      return data || [];
    },
  });
};

// Fetch all platforms
export const usePlatforms = () => {
  return useQuery({
    queryKey: ["platforms"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("platforms")
        .select("*")
        .eq("is_active", true)
        .order("name");

      if (error) throw error;
      return data || [];
    },
  });
};

// Search products (DB only)
export const useSearchProducts = (query: string, enabled = true) => {
  return useQuery({
    queryKey: ["products", "search", query],
    queryFn: async () => {
      const normalizedQuery = query.trim().toLowerCase();
      
      // For empty, "trending", or "best deals" — return all products
      if (!normalizedQuery || normalizedQuery === "trending" || normalizedQuery === "best deals") {
        const { data, error } = await supabase
          .from("products")
          .select(`
            *,
            categories(name, icon),
          brands(name, slug, logo_url),
            platform_listings(
              *,
              platforms(name, website_url)
            )
          `)
          .order("created_at", { ascending: false });
        if (error) throw error;
        return data || [];
      }

      // First try matching by category name
      const { data: catData } = await supabase
        .from("categories")
        .select("id")
        .ilike("name", `%${normalizedQuery}%`);
      
      const catIds = catData?.map(c => c.id) || [];

      let q = supabase
        .from("products")
        .select(`
          *,
          categories(name, icon),
          brands(name, slug, logo_url),
          platform_listings(
            *,
            platforms(name, website_url)
          )
        `);

      if (catIds.length > 0) {
        q = q.or(`title.ilike.%${query}%,short_description.ilike.%${query}%,category_id.in.(${catIds.join(",")})`);
      } else {
        q = q.or(`title.ilike.%${query}%,short_description.ilike.%${query}%`);
      }

      const { data, error } = await q.order("created_at", { ascending: false });
      if (error) throw error;
      return data || [];
    },
    enabled,
  });
};

export interface AiSearchGroup {
  title: string;
  why: string;
  productIds: string[];
}

export interface AiCatalogSearchResult {
  intro: string;
  budgetNote: string;
  plan: AiSearchGroup[];
}

/**
 * The AI search function answers with two group lists: `plan` sections and
 * recommended `collections`. Shoppers should see both, so merge them here.
 */
export const mapAiSearchPayload = (payload: any): AiCatalogSearchResult => {
  const groups: AiSearchGroup[] = [];
  const seen = new Set<string>();
  const push = (title: string, why: string, ids: unknown) => {
    const productIds = Array.isArray(ids) ? ids.map(String) : [];
    if (!productIds.length) return;
    const key = `${title}|${productIds.join(",")}`;
    if (seen.has(key)) return;
    seen.add(key);
    groups.push({ title, why, productIds });
  };

  (Array.isArray(payload?.plan) ? payload.plan : []).forEach((group: any) =>
    push(String(group?.title || "Curated picks"), String(group?.why || ""), group?.productIds),
  );
  (Array.isArray(payload?.collections) ? payload.collections : []).forEach((collection: any) =>
    push(String(collection?.name || "Curator collection"), String(collection?.why || ""), collection?.productIds),
  );

  return {
    intro: String(payload?.intro || ""),
    budgetNote: String(payload?.budgetNote || ""),
    plan: groups,
  };
};

/** AI ranking for all non-empty storefront searches; IDs are hydrated from the live catalog. */
export const useAiCatalogSearch = (query: string) => {
  const normalizedQuery = query.trim();
  return useQuery({
    queryKey: ["products", "ai-search", normalizedQuery],
    queryFn: async (): Promise<AiCatalogSearchResult> => {
      const { data, error } = await supabase.functions.invoke("ai-shopping-search", {
        body: { query: normalizedQuery, history: [] },
      });
      if (error) throw error;
      if ((data as any)?.error) throw new Error((data as any).error);
      const payload = (data || {}) as any;
      return mapAiSearchPayload(payload);
    },
    enabled: normalizedQuery.length >= 2,
    retry: false,
    staleTime: 10 * 60_000,
  });
};

// Track affiliate click with region info
export const trackAffiliateClick = async (listingId: string, productId?: string, categoryName?: string) => {
  let region: string | undefined;
  let countryCode: string | undefined;
  try {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
    region = tz;
    // Map timezone continent to country code for better accuracy
    const tzCountryMap: Record<string, string> = {
      "Asia/Kolkata": "IN", "Asia/Calcutta": "IN", "Asia/Mumbai": "IN",
      "America/New_York": "US", "America/Chicago": "US", "America/Denver": "US", "America/Los_Angeles": "US",
      "America/Phoenix": "US", "America/Anchorage": "US", "Pacific/Honolulu": "US",
      "Europe/London": "GB", "Europe/Berlin": "DE", "Europe/Paris": "FR",
      "Asia/Tokyo": "JP", "Asia/Shanghai": "CN", "Asia/Dubai": "AE",
      "Australia/Sydney": "AU", "America/Toronto": "CA", "America/Sao_Paulo": "BR",
      "Asia/Singapore": "SG", "Asia/Seoul": "KR", "Europe/Moscow": "RU",
    };
    countryCode = tzCountryMap[tz];
    if (!countryCode) {
      const locale = navigator.language || "en-US";
      const parts = locale.split("-");
      countryCode = parts.length > 1 ? parts[1].toUpperCase() : undefined;
    }
  } catch {}

  const { data } = await supabase.functions.invoke("track-click", {
    body: { listing_id: listingId, product_id: productId, region, country_code: countryCode, category_name: categoryName },
  });
  return data;
};

// Admin: fetch all affiliate click stats
export const useClickStats = () => {
  return useQuery({
    queryKey: ["click-stats"],
    queryFn: async () => {
      // Page through every click (the API returns at most 1,000 rows per request).
      const all: any[] = [];
      for (let page = 0; page < 20; page++) {
        const { data, error } = await supabase
          .from("affiliate_clicks")
          .select(`
            *,
            platform_listings(
              price,
              platforms(name),
              products(title, category_id, categories(name))
            )
          `)
          .order("clicked_at", { ascending: false })
          .range(page * 1000, page * 1000 + 999);
        if (error) throw error;
        all.push(...(data || []));
        if (!data || data.length < 1000) break;
      }
      return all;
    },
    staleTime: 60_000,
  });
};

// Fetch active banners for the landing page (ordered by display_order)
export const useActiveBanners = (placement: "hero" | "inline" | "all" = "hero") => {
  return useQuery({
    queryKey: ["banners", "active", placement],
    queryFn: async () => {
      let q = supabase
        .from("banners")
        .select("*")
        .eq("is_active", true);
      if (placement !== "all") {
        q = q.eq("placement", placement);
      }
      const { data, error } = await q
        .order("display_order", { ascending: true })
        .order("created_at", { ascending: false });

      if (error) throw error;
      return data || [];
    },
  });
};

// Fetch similar products from the same category (excluding given product)
export const useSimilarProducts = (categoryId: string | null | undefined, excludeProductId: string | null | undefined) => {
  return useQuery({
    queryKey: ["products", "similar", categoryId, excludeProductId],
    queryFn: async () => {
      if (!categoryId || !excludeProductId) return [];
      const { data, error } = await supabase
        .from("products")
        .select(`
          *,
          categories(name, icon),
          brands(name, slug, logo_url),
          platform_listings(
            *,
            platforms(name, website_url)
          )
        `)
        .eq("category_id", categoryId)
        .neq("id", excludeProductId)
        .eq("is_hidden", false)
        .order("created_at", { ascending: false })
        .limit(8);

      if (error) throw error;
      return data || [];
    },
    enabled: !!categoryId && !!excludeProductId,
  });
};

/** Public, aggregated click counts per product — used to rank the "Most Popular" suggestions by real reach. */
export const useProductReach = (days = 30) => {
  return useQuery({
    queryKey: ["product-reach", days],
    staleTime: 5 * 60 * 1000,
    queryFn: async () => {
      const { data, error } = await (supabase as any).rpc("get_product_reach", { days });
      if (error) throw error;
      const map: Record<string, number> = {};
      (data || []).forEach((row: any) => {
        if (row?.product_id) map[row.product_id] = Number(row.clicks) || 0;
      });
      return map;
    },
  });
};
