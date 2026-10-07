/**
 * CollectionSelect — dropdown listing the collections of a shop owner so
 * products can be filed into a collection at creation time.
 * Used by the admin add-product forms and the AI product assistant.
 */
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

export type ShopCollection = {
  id: string;
  name: string;
  slug: string;
  owner_id: string;
};

export const useShopCollections = (ownerId?: string | null) =>
  useQuery({
    queryKey: ["shop-collections", ownerId],
    queryFn: async (): Promise<ShopCollection[]> => {
      if (!ownerId) return [];
      const { data } = await supabase
        .from("collections" as any)
        .select("id, name, slug, owner_id")
        .eq("owner_id", ownerId)
        .eq("is_active", true)
        .order("display_order", { ascending: true });
      return ((data as any) || []) as ShopCollection[];
    },
    enabled: !!ownerId,
  });

/** Links a freshly created product into a collection (no-op without an id). */
export const linkProductToCollection = async (productId?: string | null, collectionId?: string | null) => {
  if (!productId || !collectionId) return;
  await supabase
    .from("product_collections" as any)
    .insert({ product_id: productId, collection_id: collectionId } as any);
};

export default function CollectionSelect({
  ownerId,
  value,
  onChange,
  label = "Collection",
  className = "",
}: {
  ownerId?: string | null;
  value: string;
  onChange: (id: string) => void;
  label?: string;
  className?: string;
}) {
  const { data: collections } = useShopCollections(ownerId);
  return (
    <div className={className}>
      <label className="text-xs font-medium text-muted-foreground mb-1 block">{label}</label>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="w-full px-3.5 py-2.5 rounded-xl bg-secondary border border-border text-sm focus:outline-none focus:ring-2 focus:ring-primary/30 text-foreground"
      >
        <option value="">— No collection —</option>
        {(collections || []).map((c) => (
          <option key={c.id} value={c.id}>
            {c.name}
          </option>
        ))}
      </select>
      {(collections || []).length === 0 && (
        <p className="text-[11px] text-muted-foreground mt-1">
          No collections yet — create them in Shop Studio.
        </p>
      )}
    </div>
  );
}
