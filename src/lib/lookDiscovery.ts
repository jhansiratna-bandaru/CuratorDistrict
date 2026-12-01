import type { ProcessedProduct } from "@/lib/productHelpers";

export type LookCurator = {
  ownerId: string;
  name: string;
  slug: string;
  avatarUrl: string | null;
  verified: boolean;
};

export type DiscoveredLook = {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  coverUrl: string | null;
  displayOrder: number;
  createdAt: string;
  curator: LookCurator;
  products: ProcessedProduct[];
};

export type LookFilters = {
  query?: string;
  curatorId?: string;
  category?: string;
};

/** Search the look, its curator, and every product without requiring exact word order. */
export function filterLooks(looks: DiscoveredLook[], filters: LookFilters): DiscoveredLook[] {
  const words = (filters.query ?? "").trim().toLowerCase().split(/\s+/).filter(Boolean);
  const curatorId = filters.curatorId || "all";
  const category = filters.category || "all";

  return looks.filter((look) => {
    if (curatorId !== "all" && look.curator.ownerId !== curatorId) return false;
    if (category !== "all" && !look.products.some((product) => product.category === category)) return false;
    if (!words.length) return true;

    const haystack = [
      look.name,
      look.description ?? "",
      look.curator.name,
      ...look.products.flatMap((product) => [product.title, product.category, product.brand ?? "", ...product.tags]),
    ].join(" ").toLowerCase();
    return words.every((word) => haystack.includes(word));
  });
}

export function lookCategories(looks: DiscoveredLook[]): string[] {
  return Array.from(new Set(looks.flatMap((look) => look.products.map((product) => product.category))))
    .filter((category) => category && category !== "Uncategorized")
    .sort((a, b) => a.localeCompare(b));
}

/** Base catalogue total; the shopping dialog substitutes any live flash-sale prices. */
export function lookBaseTotal(look: Pick<DiscoveredLook, "products">): number {
  return look.products.reduce((total, product) => total + Math.max(0, product.bestPrice || 0), 0);
}
