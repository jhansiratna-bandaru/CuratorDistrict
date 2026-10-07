// Helpers to weave inline sponsored banners into product card lists.

import type { BannerMediaItem } from "@/components/BannerMedia";

export type CardItem<T> =
  | { kind: "product"; data: T; key: string }
  | { kind: "banner"; data: BannerMediaItem; key: string };

/**
 * Interleaves banners into a list of products, one banner after every
 * `every` products (default 4). Banners cycle if there are fewer banners
 * than slots.
 */
export function weaveBanners<T extends { id: string }>(
  products: T[],
  banners: BannerMediaItem[] | undefined,
  every = 4,
): CardItem<T>[] {
  if (!products?.length) return [];
  if (!banners?.length) {
    return products.map((p) => ({ kind: "product" as const, data: p, key: p.id }));
  }

  const out: CardItem<T>[] = [];
  let bIdx = 0;
  products.forEach((p, i) => {
    out.push({ kind: "product", data: p, key: p.id });
    const isLast = i === products.length - 1;
    if (!isLast && (i + 1) % every === 0) {
      const banner = banners[bIdx % banners.length];
      bIdx += 1;
      out.push({ kind: "banner", data: banner, key: `banner-${banner.id}-${i}` });
    }
  });
  return out;
}
