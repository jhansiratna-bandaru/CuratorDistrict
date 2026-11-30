import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { groupPrintifyProducts } from '@/lib/printifyGroups';

export interface SubadminProfile {
  user_id: string;
  display_name: string;
  shop_slug: string;
  amazon_tag: string | null;
  allowed_pages: string[];
  is_active: boolean;
}

export const useSubadminProfile = () => {
  const { user } = useAuth();
  return useQuery({
    queryKey: ["subadmin-profile", user?.id],
    queryFn: async (): Promise<SubadminProfile | null> => {
      if (!user) return null;
      const { data } = await supabase
        .from("subadmin_profiles")
        .select("*")
        .eq("user_id", user.id)
        .maybeSingle();
      return (data as any) ?? null;
    },
    enabled: !!user,
  });
};

export const useIsSubadmin = () => {
  const { user } = useAuth();
  return useQuery({
    queryKey: ["is-subadmin", user?.id],
    queryFn: async () => {
      if (!user) return false;
      const { data } = await supabase.rpc("has_role", { _user_id: user.id, _role: "subadmin" as any });
      return !!data;
    },
    enabled: !!user,
  });
};

export const useSubadminBySlug = (slug: string | undefined) => {
  return useQuery({
    queryKey: ["subadmin-by-slug", slug],
    queryFn: async (): Promise<SubadminProfile | null> => {
      if (!slug) return null;
      const { data } = await supabase
        .from("subadmin_profiles")
        .select("*")
        .eq("shop_slug", slug)
        .eq("is_active", true)
        .maybeSingle();
      return (data as any) ?? null;
    },
    enabled: !!slug,
  });
};

export const useSubadminProducts = (ownerId: string | undefined) => {
  return useQuery({
    queryKey: ["subadmin-products", ownerId],
    queryFn: async () => {
      if (!ownerId) return [];
      const { data, error } = await supabase
        .from("products")
        .select(`*, categories(name, icon),
          brands(name, slug, logo_url), platform_listings(*, platforms(name, website_url))`)
        .eq("owner_id", ownerId)
        .eq("is_hidden", false)
        .order("created_at", { ascending: false });
      if (error) throw error;
      return groupPrintifyProducts(data || []);
    },
    enabled: !!ownerId,
  });
};

export const PAGE_OPTIONS = [
  { id: "products", label: "My Products" },
  { id: "add", label: "Add Product" },
  { id: "ai", label: "Content Assistant" },
  { id: "social", label: "Social Posts" },
  { id: "video-ads", label: "Make video ads" },
  { id: "import", label: "Auto-Import" },
  { id: "orders", label: "Orders" },
  { id: "delivery", label: "Delivery" },
  { id: "analytics", label: "Analytics" },
  { id: "socials", label: "Social Accounts" },
  { id: "live", label: "Live Shows" },
  { id: "settings", label: "Shop Settings" },
];

/** Pages every sub-admin always keeps, regardless of configuration. */
export const ALWAYS_ALLOWED_PAGES = ["products", "settings"];


/**
 * Rewrites an Amazon affiliate URL to use the given tag.
 * If url contains a `tag=` query param, replaces it; otherwise appends.
 */
export function rewriteAffiliateTag(url: string, tag: string | null | undefined): string {
  if (!url || !tag) return url;
  try {
    const u = new URL(url);
    if (!u.hostname.includes("amazon") && !u.hostname.includes("amzn")) return url;
    u.searchParams.set("tag", tag);
    return u.toString();
  } catch {
    return url;
  }
}
