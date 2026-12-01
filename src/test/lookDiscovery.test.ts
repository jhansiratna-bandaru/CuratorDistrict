import { describe, expect, it } from "vitest";
import { filterLooks, lookBaseTotal, lookCategories, type DiscoveredLook } from "@/lib/lookDiscovery";
import type { ProcessedProduct } from "@/lib/productHelpers";

function product(id: string, title: string, category: string, bestPrice: number, tags: string[] = []): ProcessedProduct {
  return { id, title, category, bestPrice, tags, brand: null } as ProcessedProduct;
}

const looks: DiscoveredLook[] = [
  {
    id: "look-1", name: "Sunday Reset", slug: "sunday-reset", description: "A calm workspace", coverUrl: null,
    displayOrder: 0, createdAt: "2026-11-01", curator: { ownerId: "shop-1", name: "Home Edit", slug: "home", avatarUrl: null, verified: true },
    products: [product("p1", "Linen desk lamp", "Home Office", 12.5), product("p2", "Oak organizer", "Home Office", 7.25)],
  },
  {
    id: "look-2", name: "City Layers", slug: "city-layers", description: "Cool weather staples", coverUrl: null,
    displayOrder: 0, createdAt: "2026-11-02", curator: { ownerId: "shop-2", name: "Velvet Style", slug: "velvet", avatarUrl: null, verified: false },
    products: [product("p3", "Wool coat", "Fashion", 80, ["Hot Deal"]), product("p4", "Leather boots", "Shoes", 60)],
  },
];

describe("global look discovery", () => {
  it("matches every search word against look, curator, product and tag details", () => {
    expect(filterLooks(looks, { query: "velvet wool" }).map((look) => look.id)).toEqual(["look-2"]);
    expect(filterLooks(looks, { query: "home linen" }).map((look) => look.id)).toEqual(["look-1"]);
    expect(filterLooks(looks, { query: "hot deal" }).map((look) => look.id)).toEqual(["look-2"]);
    expect(filterLooks(looks, { query: "missing" })).toEqual([]);
  });

  it("combines curator and category filters", () => {
    expect(filterLooks(looks, { curatorId: "shop-2", category: "Fashion" }).map((look) => look.id)).toEqual(["look-2"]);
    expect(filterLooks(looks, { curatorId: "shop-2", category: "Home Office" })).toEqual([]);
  });

  it("returns unique sorted product categories", () => {
    expect(lookCategories(looks)).toEqual(["Fashion", "Home Office", "Shoes"]);
  });

  it("sums the current base prices of every piece", () => {
    expect(lookBaseTotal(looks[0])).toBe(19.75);
    expect(lookBaseTotal(looks[1])).toBe(140);
  });
});
