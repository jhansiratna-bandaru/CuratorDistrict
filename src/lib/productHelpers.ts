// Helper to compute derived product data from DB rows
import type { Tables } from "@/integrations/supabase/types";
import { groupPrintifyProducts, printifyOptions } from '@/lib/printifyGroups';

type ProductRow = Tables<"products"> & {
  categories: { name: string; icon: string | null } | null;
  brands?: { name: string; slug: string | null; logo_url: string | null } | null;
  platform_listings: (Tables<"platform_listings"> & {
    platforms: { name: string; website_url: string | null; is_active?: boolean } | null;
  })[];
};

export interface ProcessedProduct {
  id: string;
  title: string;
  shortDescription: string;
  fullDescription: string;
  image: string;
  images: string[];
  /** Product videos shown with the photos on the product page. */
  videos?: string[];
  category: string;
  categoryIcon: string;
  brand: string | null;
  brandSlug: string | null;
  brandLogo: string | null;
  bestPrice: number;
  originalPrice: number;
  discountPercent: number;
  bestPlatform: string;
  rating: number;
  reviewCount: number;
  priceFetchedAt: string | null;
  listings: {
    id: string;
    platform: string;
    price: number;
    originalPrice: number;
    deliveryTime: string;
    rating: number;
    reviewCount: number;
    affiliateUrl: string;
    inStock: boolean;
    priceFetchedAt: string | null;
  }[];
  isPriceDrop: boolean;
  tags: string[];
  isFeatured: boolean;
  isHidden: boolean;
  slug: string | null;
  ownerId: string | null;
  createdAt: string;
  expiredAt: string | null;
  /** "own" = the curator ships it themselves (Buy Now / cart). "affiliate" = external deal. */
  storeType: "affiliate" | "own";
  /** Per-product AI preview control: auto detect, force Try On, force View in Room, or off. */
  visualizeMode: "auto" | "tryon" | "room" | "off";
  /** Made to order and printed through Printify. */
  printifyEnabled: boolean;
  /** Print partner for made-to-order items. */
  podProvider: "printify" | "printful" | null;
  /** Shoppers upload their own artwork before buying. */
  allowCustomDesign: boolean;
  /** Short guidance shown next to the upload box. */
  customDesignNote: string | null;
  variants?: ReturnType<typeof printifyOptions>;
}

/**
 * Tidy titles copied straight from an Amazon page, which look like
 * "Amazon.com: Linen Throw Pillow Cover : Home & Kitchen".
 * Drops the "Amazon.com:" start and, for those titles, the department at the end.
 */
export const cleanProductTitle = (raw: string): string => {
  const title = (raw || "").trim();
  const prefix = /^Amazon[\w.]*\s*[:：\-–]\s*/i;
  if (!prefix.test(title)) return title;
  const withoutPrefix = title.replace(prefix, "");
  const withoutDepartment = withoutPrefix.replace(/\s+:\s+[^:]+$/, "").trim();
  return withoutDepartment || withoutPrefix.trim();
};

export const processProduct = (p: ProductRow): ProcessedProduct => {
  const variants = printifyOptions(p);
  const listings = (p.platform_listings || [])
    .filter((listing) => listing.in_stock && listing.platforms?.is_active !== false)
    .map((l) => ({
    id: l.id,
    platform: l.platforms?.name || "Unknown",
    price: Number(l.price),
    originalPrice: Number(l.original_price || l.price),
    deliveryTime: l.delivery_time || "2-5 days",
    rating: Number(l.rating || 0),
    reviewCount: l.review_count || 0,
    affiliateUrl: l.affiliate_url || "#",
    inStock: l.in_stock,
    priceFetchedAt: (l as any).price_fetched_at || (l as any).updated_at || null,
    }));

  const bestListing = listings.reduce(
    (best, l) => (l.price < best.price ? l : best),
    listings[0] || { price: 0, originalPrice: 0, platform: "N/A", rating: 0, reviewCount: 0 }
  );

  const maxOriginal = Math.max(...listings.map((l) => l.originalPrice), bestListing.originalPrice || 0);
  const discount = maxOriginal > 0 && bestListing.price > 0
    ? Math.round(((maxOriginal - bestListing.price) / maxOriginal) * 100)
    : 0;

  const primaryImage = p.image_url || "/placeholder.svg";
  const extraImages = (p as any).image_urls || [];
  const allImages = [primaryImage, ...extraImages.filter((u: string) => u && u !== primaryImage)];

  const cleanTitle = cleanProductTitle(p.title);

  return {
    id: p.id,
    title: variants.length ? cleanTitle.replace(/ — .*$/, '') : cleanTitle,
    shortDescription: p.short_description || "",
    fullDescription: p.full_description || "",
    image: primaryImage,
    images: allImages,
    videos: ((p as any).video_urls || []).filter(Boolean),
    category: p.categories?.name || "Uncategorized",
    categoryIcon: p.categories?.icon || "📦",
    brand: (p as any).brands?.name ?? null,
    brandSlug: (p as any).brands?.slug ?? null,
    brandLogo: (p as any).brands?.logo_url ?? null,
    bestPrice: variants.some(v => v.available) ? Math.min(...variants.filter(v => v.available).map(v => v.price)) : bestListing.price,
    originalPrice: variants.length ? 0 : maxOriginal,
    discountPercent: variants.length ? 0 : discount,
    bestPlatform: bestListing.platform,
    rating: Number(p.rating || bestListing.rating || 0),
    reviewCount: p.review_count || bestListing.reviewCount || 0,
    listings,
    priceFetchedAt: (bestListing as any).priceFetchedAt || null,
    isPriceDrop: (p.tags || []).includes("Price Drop"),
    tags: p.tags || [],
    isFeatured: p.is_featured,
    isHidden: (p as any).is_hidden ?? false,
    slug: (p as any).slug ?? null,
    ownerId: (p as any).owner_id ?? null,
    createdAt: (p as any).created_at ?? "",
    expiredAt: (p as any).expired_at ?? null,
    storeType: ((p as any).store_type === "own" ? "own" : "affiliate") as "affiliate" | "own",
    visualizeMode: (["auto", "tryon", "room", "off"].includes((p as any).visualize_mode)
      ? (p as any).visualize_mode
      : "auto") as "auto" | "tryon" | "room" | "off",
    printifyEnabled: Boolean((p as any).printify_enabled),
    podProvider: ((p as any).pod_provider ?? ((p as any).printify_enabled ? "printify" : null)) as any,
    allowCustomDesign: Boolean((p as any).allow_custom_design),
    customDesignNote: (p as any).custom_design_note ?? null,
    variants,
  };
};

export const processProducts = (products: ProductRow[]): ProcessedProduct[] => {
  return groupPrintifyProducts(products).map(processProduct);
};
