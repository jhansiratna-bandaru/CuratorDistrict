import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

export interface LabelValue { label: string; value: number; visitors?: number }
export interface AnalyticsOverview {
  from: string; to: string; bucket: "day" | "week";
  clicks: number; prev_clicks: number;
  views: number; prev_views: number;
  visitors: number; prev_visitors: number;
  clicked_value: number; live_visitors: number;
  series: { date: string; clicks: number; views: number; visitors: number }[];
  top_products: { id: string | null; title: string; image_url: string | null; clicks: number; value: number }[];
  platforms: LabelValue[]; categories: LabelValue[]; click_countries: LabelValue[]; shops: LabelValue[];
  top_pages: LabelValue[]; countries: LabelValue[]; devices: LabelValue[]; referrers: LabelValue[];
  business: {
    new_applications: number; pending_applications: number; new_subscribers: number;
    orders: number; paid_orders: number; awaiting_shipment: number;
    revenue: { currency: string; total: number }[];
    deep_link_clicks: number; active_shops: number; products: number; hidden_products: number;
  };
}

const toMinute = (iso: string) => new Date(Math.floor(Date.parse(iso) / 60_000) * 60_000).toISOString();

export function useAdminAnalytics(from: string | null, to: string) {
  // Round to the minute so the query key stays stable between renders.
  const f = from ? toMinute(from) : null;
  const t = toMinute(to);
  return useQuery({
    queryKey: ["admin-analytics-overview", f, t],
    placeholderData: (prev) => prev,
    queryFn: async () => {
      const { data, error } = await (supabase.rpc as any)("admin_analytics_overview", { _from: f, _to: t });
      if (error) throw error;
      return data as AnalyticsOverview;
    },
    staleTime: 60_000,
    refetchInterval: 120_000,
  });
}

export function useCommissionPercent() {
  return useQuery({
    queryKey: ["admin-setting", "est_commission_percent"],
    queryFn: async () => {
      const { data } = await supabase.from("admin_settings").select("value").eq("key", "est_commission_percent").maybeSingle();
      const n = Number(data?.value);
      return Number.isFinite(n) && n >= 0 ? n : 4;
    },
  });
}

export interface ProductClickCount {
  product_id: string; title: string; image_url: string | null; shop: string;
  clicks_7d: number; clicks_30d: number; clicks_total: number; last_click: string | null;
}

/** Shopper "View Deal" clicks per product (admins, shop owners and bots left out). */
export function useProductClickCounts(search: string) {
  const q = search.trim();
  return useQuery({
    queryKey: ["admin-product-click-counts", q],
    placeholderData: (prev) => prev,
    queryFn: async () => {
      const rpc = supabase.rpc as unknown as (fn: string, args: object) => PromiseLike<{ data: ProductClickCount[] | null; error: Error | null }>;
      const { data, error } = await rpc("admin_product_click_counts", { _search: q || null, _limit: 500 });
      if (error) throw error;
      return (data || []).map((r) => ({
        ...r,
        clicks_7d: Number(r.clicks_7d) || 0,
        clicks_30d: Number(r.clicks_30d) || 0,
        clicks_total: Number(r.clicks_total) || 0,
      })) as ProductClickCount[];
    },
    staleTime: 60_000,
  });
}
