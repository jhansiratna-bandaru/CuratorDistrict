import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { processProducts } from "@/lib/productHelpers";
import type { DiscoveredLook, LookCurator } from "@/lib/lookDiscovery";

type CollectionRow = {
  id: string;
  owner_id: string;
  name: string;
  slug: string;
  description: string | null;
  cover_url: string | null;
  display_order: number;
  created_at: string;
  product_collections: { product_id: string }[];
};

type ShopRow = {
  user_id: string;
  display_name: string;
  shop_slug: string;
  avatar_url: string | null;
  verified: boolean;
};

/** Active 2–5 piece looks from every active curator shop. */
export function useAllLooks() {
  return useQuery({
    queryKey: ["all-shop-the-looks"],
    queryFn: async (): Promise<DiscoveredLook[]> => {
      const { data: collectionData, error: collectionError } = await supabase
        .from("collections")
        .select("id, owner_id, name, slug, description, cover_url, display_order, created_at, product_collections(product_id)")
        .eq("is_active", true)
        .order("display_order", { ascending: true })
        .order("created_at", { ascending: false })
        .limit(200);
      if (collectionError) throw collectionError;

      const collections = (collectionData ?? []) as CollectionRow[];
      const ownerIds = Array.from(new Set(collections.map((look) => look.owner_id)));
      if (!ownerIds.length) return [];

      const { data: shopData, error: shopError } = await supabase
        .from("subadmin_profiles")
        .select("user_id, display_name, shop_slug, avatar_url, verified")
        .in("user_id", ownerIds)
        .eq("is_active", true);
      if (shopError) throw shopError;

      const curatorByOwner = new Map<string, LookCurator>();
      ((shopData ?? []) as ShopRow[]).forEach((shop) => {
        curatorByOwner.set(shop.user_id, {
          ownerId: shop.user_id,
          name: shop.display_name,
          slug: shop.shop_slug,
          avatarUrl: shop.avatar_url,
          verified: shop.verified,
        });
      });

      const visibleCollections = collections.filter((look) => curatorByOwner.has(look.owner_id));
      const productIds = Array.from(new Set(visibleCollections.flatMap((look) =>
        look.product_collections.map((link) => link.product_id),
      )));
      if (!productIds.length) return [];

      const { data: productData, error: productError } = await supabase
        .from("products")
        .select("*, categories(name, icon), brands(name, slug, logo_url), platform_listings(*, platforms(name, website_url, is_active))")
        .in("id", productIds)
        .eq("is_hidden", false);
      if (productError) throw productError;

      const productById = new Map(processProducts((productData ?? []) as any).map((product) => [product.id, product]));
      const now = Date.now();

      return visibleCollections.flatMap((look) => {
        const products = look.product_collections
          .map((link) => productById.get(link.product_id))
          .filter((product): product is NonNullable<typeof product> => Boolean(product))
          .filter((product) => !product.isHidden && (!product.expiredAt || Date.parse(product.expiredAt) > now));
        if (products.length < 2 || products.length > 5) return [];

        return [{
          id: look.id,
          name: look.name,
          slug: look.slug,
          description: look.description,
          coverUrl: look.cover_url,
          displayOrder: look.display_order,
          createdAt: look.created_at,
          curator: curatorByOwner.get(look.owner_id)!,
          products,
        }];
      });
    },
    staleTime: 60_000,
  });
}
