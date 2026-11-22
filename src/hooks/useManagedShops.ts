import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

export const MANAGED_SHOPS_KEY = "admin_managed_shops";

export interface ShopRow {
  user_id: string;
  display_name: string | null;
  shop_slug: string;
  store_type: string;
  is_active: boolean;
}

/** Parse the saved list of shop IDs the admin manages. */
export function parseManagedIds(value: string | null | undefined): string[] {
  if (!value) return [];
  try {
    const v = JSON.parse(value);
    return Array.isArray(v) ? v.filter((x) => typeof x === "string") : [];
  } catch {
    return [];
  }
}

export function useAllShops() {
  return useQuery({
    queryKey: ["admin-all-shops"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("subadmin_profiles")
        .select("user_id, display_name, shop_slug, store_type, is_active")
        .order("display_name");
      if (error) throw error;
      return (data || []) as ShopRow[];
    },
  });
}

export function useManagedShopIds() {
  return useQuery({
    queryKey: ["admin-managed-shop-ids"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("admin_settings")
        .select("value")
        .eq("key", MANAGED_SHOPS_KEY)
        .maybeSingle();
      if (error) throw error;
      return parseManagedIds(data?.value);
    },
  });
}

export async function saveManagedShopIds(ids: string[]) {
  const value = JSON.stringify(ids);
  const { data: existing } = await supabase
    .from("admin_settings").select("id").eq("key", MANAGED_SHOPS_KEY).maybeSingle();
  const res = existing
    ? await supabase.from("admin_settings").update({ value }).eq("key", MANAGED_SHOPS_KEY)
    : await supabase.from("admin_settings").insert({ key: MANAGED_SHOPS_KEY, value });
  if (res.error) throw res.error;
}

/** Shops the admin manages, in display order. Empty selection = none. */
export function useManagedShops() {
  const { data: all = [] } = useAllShops();
  const { data: ids = [] } = useManagedShopIds();
  const qc = useQueryClient();
  return {
    shops: all.filter((s) => ids.includes(s.user_id)),
    refresh: () => qc.invalidateQueries({ queryKey: ["admin-managed-shop-ids"] }),
  };
}

export const MAIN_SHOP_KEY = "main_shop_slug";

/** Slug of the house shop admins add products to by default (Admin → Managed Shops). */
export async function fetchMainShopSlug(): Promise<string | null> {
  const { data } = await supabase.from("admin_settings").select("value").eq("key", MAIN_SHOP_KEY).maybeSingle();
  return (data?.value || "").trim() || null;
}

export function useMainShop() {
  return useQuery({
    queryKey: ["admin-main-shop"],
    queryFn: async () => {
      const slug = await fetchMainShopSlug();
      if (!slug) return null;
      const { data } = await supabase
        .from("subadmin_profiles")
        .select("user_id, display_name, shop_slug, store_type, is_active")
        .eq("shop_slug", slug)
        .maybeSingle();
      return (data as ShopRow | null) || null;
    },
  });
}

export async function saveMainShopSlug(slug: string) {
  const { error } = await supabase.from("admin_settings").upsert({ key: MAIN_SHOP_KEY, value: slug }, { onConflict: "key" });
  if (error) throw error;
}
