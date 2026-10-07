// Global product card (tile) design configuration.
// Stored in admin_settings under the key `product_card_config` as JSON,
// edited in Admin → Card Design and applied to every DealCard site-wide.

import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

export const CARD_CONFIG_KEY = "product_card_config";

export type CardRatio = "4/5" | "1/1" | "3/4" | "16/9";
export type CardStyle = "flat" | "bordered" | "shadow";

export interface CardConfig {
  // Visibility
  showBrand: boolean;
  showCurator: boolean;
  showTitle: boolean;
  showPrice: boolean;
  showOriginalPrice: boolean;
  showDiscountBadge: boolean;
  showNewBadge: boolean;
  showRating: boolean;
  showWishlist: boolean;
  showLikes: boolean;
  showComments: boolean;
  showShare: boolean;
  showVisualize: boolean;
  showHoverCta: boolean;
  showMobileCta: boolean;
  // Style
  imageRatio: CardRatio;
  cornerRadius: number; // px
  cardStyle: CardStyle;
  imageZoomOnHover: boolean;
  titleLines: 1 | 2 | 3;
  badgeBg: string; // hex
  badgeText: string; // hex
  ctaLabelAffiliate: string;
  ctaLabelOwn: string;
}

export const DEFAULT_CARD_CONFIG: CardConfig = {
  showBrand: true,
  showCurator: true,
  showTitle: true,
  showPrice: true,
  showOriginalPrice: true,
  showDiscountBadge: true,
  showNewBadge: true,
  showRating: true,
  showWishlist: true,
  showLikes: true,
  showComments: true,
  showShare: true,
  showVisualize: true,
  showHoverCta: true,
  showMobileCta: true,
  imageRatio: "4/5",
  cornerRadius: 0,
  cardStyle: "flat",
  imageZoomOnHover: true,
  titleLines: 2,
  badgeBg: "#ffffff",
  badgeText: "#000000",
  ctaLabelAffiliate: "Shop the Piece",
  ctaLabelOwn: "Buy Now",
};

export const mergeCardConfig = (raw: unknown): CardConfig => {
  if (!raw || typeof raw !== "object") return DEFAULT_CARD_CONFIG;
  return { ...DEFAULT_CARD_CONFIG, ...(raw as Partial<CardConfig>) };
};

export const parseCardConfig = (value: string | null | undefined): CardConfig => {
  if (!value) return DEFAULT_CARD_CONFIG;
  try {
    return mergeCardConfig(JSON.parse(value));
  } catch {
    return DEFAULT_CARD_CONFIG;
  }
};

/** Read the global card design config (cached). */
export const useCardConfig = () => {
  const { data } = useQuery({
    queryKey: ["card-config"],
    queryFn: async () => {
      const { data } = await supabase
        .from("admin_settings")
        .select("value")
        .eq("key", CARD_CONFIG_KEY)
        .maybeSingle();
      return parseCardConfig(data?.value);
    },
    staleTime: 5 * 60 * 1000,
  });
  return data || DEFAULT_CARD_CONFIG;
};

export const RATIO_CLASS: Record<CardRatio, string> = {
  "4/5": "aspect-[4/5]",
  "1/1": "aspect-square",
  "3/4": "aspect-[3/4]",
  "16/9": "aspect-video",
};

export const CLAMP_CLASS: Record<number, string> = {
  1: "line-clamp-1",
  2: "line-clamp-2",
  3: "line-clamp-3",
};
