import type { ProcessedProduct } from "@/lib/productHelpers";

export type MarketTab = "Latest Finds" | "Looks" | "Most Popular" | "Wellness" | "For You";

export const marketTabs: MarketTab[] = ["Latest Finds", "Looks", "Most Popular", "Wellness", "For You"];

export const marketTabIds: Record<MarketTab, "latest" | "looks" | "popular" | "wellness" | "for_you"> = {
  "Latest Finds": "latest",
  Looks: "looks",
  "Most Popular": "popular",
  Wellness: "wellness",
  "For You": "for_you",
};

export interface MerchandisingContext {
  wishlistIds?: string[];
  preferences?: string[];
  orderedIds?: string[];
  featuredId?: string | null;
  excludedIds?: string[];
  pinnedIds?: string[];
  boosts?: Record<string, number>;
}

const looksTerms = ["home", "fashion", "style", "living", "decor", "wear", "accessor", "beauty", "travel"];
const wellnessTerms = [
  "fitness", "workout", "exercise", "gym", "yoga", "pilates", "running", "cross-training",
  "activewear", "sports bra", "legging", "dumbbell", "kettlebell", "resistance band",
  "treadmill", "foam roller", "massage gun", "protein", "hydration", "cycling", "hiking",
];
const homeTerms = ["home", "living", "decor", "kitchen", "room", "desk", "garden", "lifestyle"];
const fashionTerms = [
  "fashion", "apparel", "clothing", "dress", "shirt", "top", "pants", "jeans",
  "shoe", "sneaker", "boot", "handbag", "bag", "accessor", "jewelry", "jewellery",
  "watch", "beauty", "makeup", "skincare", "style", "wear",
];

const textOf = (product: ProcessedProduct) =>
  `${product.title} ${product.category} ${product.tags.join(" ")}`.toLowerCase();

const matches = (product: ProcessedProduct, terms: string[]) =>
  terms.some((term) => textOf(product).includes(term));

const engagement = (product: ProcessedProduct) => {
  const signals = [
    { rating: product.rating, reviews: product.reviewCount },
    ...product.listings.map((listing) => ({
      rating: listing.rating,
      reviews: listing.reviewCount,
    })),
  ];
  return signals.reduce(
    (best, signal) => {
      const score = signal.rating * Math.log10(signal.reviews + 1);
      const bestScore = best.rating * Math.log10(best.reviews + 1);
      return score > bestScore ? signal : best;
    },
    { rating: 0, reviews: 0 },
  );
};

export const isSpotlightEligible = (product: ProcessedProduct) =>
  Boolean(product.brand?.trim()) ||
  matches(product, fashionTerms);

const spotlightScore = (product: ProcessedProduct, now: number) => {
  const productEngagement = engagement(product);
  const ageHours = product.createdAt
    ? Math.max(0, (now - new Date(product.createdAt).getTime()) / 3_600_000)
    : 10_000;
  const freshness = Math.max(0, 48 - ageHours) * 2;
  const imageQuality = product.image && product.image !== "/placeholder.svg" ? 20 : 0;
  return (
    freshness +
    (product.brand ? 40 : 0) +
    (product.isFeatured ? 25 : 0) +
    (product.ownerId ? 12 : 0) +
    imageQuality +
    productEngagement.rating * Math.log10(productEngagement.reviews + 1) * 8
  );
};

export interface SpotlightSelectionOptions {
  now?: number;
  previousId?: string | null;
  pinnedId?: string | null;
  requireFreshCandidate?: boolean;
}

export const selectRotatingSpotlight = (
  products: ProcessedProduct[],
  {
    now = Date.now(),
    previousId = null,
    pinnedId = null,
    requireFreshCandidate = false,
  }: SpotlightSelectionOptions = {},
) => {
  const pinned = pinnedId ? products.find((product) => product.id === pinnedId) : undefined;
  if (pinned) return pinned;

  const eligible = products.filter(isSpotlightEligible);
  const freshCutoff = now - 12 * 60 * 60 * 1000;
  const fresh = eligible.filter(
    (product) => product.createdAt && new Date(product.createdAt).getTime() >= freshCutoff,
  );
  const pool = requireFreshCandidate ? fresh : (fresh.length ? fresh : eligible);
  const alternatives = pool.filter((product) => product.id !== previousId);
  const candidates = alternatives.length ? alternatives : pool;
  const selected = [...candidates].sort(
    (a, b) => spotlightScore(b, now) - spotlightScore(a, now),
  )[0];

  if (selected) return selected;
  return previousId ? eligible.find((product) => product.id === previousId) : undefined;
};

export const rankPopular = (products: ProcessedProduct[]) =>
  [...products].sort(
    (a, b) => {
      const aEngagement = engagement(a);
      const bEngagement = engagement(b);
      return (
        ((bEngagement.rating * Math.log10(bEngagement.reviews + 1)) -
          (aEngagement.rating * Math.log10(aEngagement.reviews + 1))) ||
        (bEngagement.reviews - aEngagement.reviews) ||
        (Number(b.isFeatured) - Number(a.isFeatured))
      );
    },
  );

/** Apply a server's ordered IDs without ever returning products outside the live catalog. */
const applyServerOrder = (products: ProcessedProduct[], orderedIds?: string[]) => {
  if (orderedIds === undefined) return products;
  if (orderedIds.length === 0) return [];
  const byId = new Map(products.map((product) => [product.id, product]));
  return orderedIds.flatMap((id) => {
    const product = byId.get(id);
    if (!product) return [];
    byId.delete(id);
    return [product];
  });
};

/** How many of a tab's themed keywords a product matches — used for relevance ranking. */
const termHits = (product: ProcessedProduct, terms: string[]) => {
  const text = textOf(product);
  return terms.reduce((count, term) => (text.includes(term.toLowerCase()) ? count + 1 : count), 0);
};

const recencyScore = (product: ProcessedProduct, now = Date.now()) => {
  if (!product.createdAt) return 0;
  const days = Math.max(0, (now - new Date(product.createdAt).getTime()) / 86_400_000);
  return Math.max(0, 30 - days) / 3;
};

const qualityScore = (product: ProcessedProduct) => {
  const e = engagement(product);
  return (
    e.rating * Math.log10(e.reviews + 1) * 3 +
    (product.image && product.image !== "/placeholder.svg" ? 3 : 0) +
    (product.brand ? 2 : 0) +
    (product.isFeatured ? 4 : 0) +
    Math.min(product.discountPercent || 0, 60) / 12
  );
};

/** Relevance ranking for a tab: theme fit first, then quality and freshness. */
const rankByRelevance = (products: ProcessedProduct[], terms: string[], now = Date.now()) =>
  [...products]
    .map((product) => ({
      product,
      score: termHits(product, terms) * 6 + qualityScore(product) + recencyScore(product, now),
    }))
    .sort((a, b) => b.score - a.score)
    .map((entry) => entry.product);

export const selectMarketProducts = (
  products: ProcessedProduct[],
  tab: MarketTab,
  context: MerchandisingContext = {},
) => {
  const excluded = new Set(context.excludedIds || []);
  const eligibleProducts = products.filter((product) => !excluded.has(product.id));
  let ranked: ProcessedProduct[];
  if (tab === "Most Popular") ranked = rankPopular(eligibleProducts);
  else if (tab === "Looks") {
    const terms = [...fashionTerms, ...looksTerms];
    ranked = rankByRelevance(eligibleProducts.filter((product) => matches(product, terms)), terms);
  } else if (tab === "Wellness") {
    ranked = rankByRelevance(
      eligibleProducts.filter((product) => matches(product, wellnessTerms)),
      wellnessTerms,
    );
  } else if (tab === "For You") {
    const wishlist = new Set(context.wishlistIds || []);
    const preferences = (context.preferences || []).map((term) => term.toLowerCase());
    const relevant = eligibleProducts.filter((product) =>
      matches(product, homeTerms) ||
      preferences.some((term) => textOf(product).includes(term)) ||
      wishlist.has(product.id),
    );
    ranked = rankPopular(relevant);
  } else {
    const now = Date.now();
    ranked = [...eligibleProducts]
      .map((product) => ({
        product,
        score: recencyScore(product, now) * 2 + qualityScore(product),
      }))
      .sort((a, b) => b.score - a.score)
      .map((entry) => entry.product);
  }
  if (context.pinnedIds?.length && !context.orderedIds?.length) {
    const pinOrder = new Map(context.pinnedIds.map((id, index) => [id, index]));
    ranked = [...ranked].sort((a, b) =>
      Number(pinOrder.has(b.id)) - Number(pinOrder.has(a.id)) ||
      (pinOrder.get(a.id) ?? Number.MAX_SAFE_INTEGER) - (pinOrder.get(b.id) ?? Number.MAX_SAFE_INTEGER));
  }
  if (context.boosts && !context.orderedIds?.length) {
    ranked = [...ranked].sort((a, b) =>
      (context.boosts?.[b.id] || 0) - (context.boosts?.[a.id] || 0));
  }
  return applyServerOrder(ranked, context.orderedIds);
};

const priorityTags = ["featured", "hero pick", "curator's pick", "curators pick", "trending", "bestseller"];

/** Hero pick for a tab: the strongest product among that tab's top relevance results. */
export const selectFeaturedProduct = (products: ProcessedProduct[], tab: MarketTab) => {
  const shortlist = products.slice(0, 12);
  if (!shortlist.length) return undefined;
  const scored = shortlist
    .map((product, position) => ({
      product,
      score:
        qualityScore(product) +
        recencyScore(product) +
        (shortlist.length - position) * 1.5 +
        (product.isFeatured ||
        product.tags.some((tag) => priorityTags.includes(tag.trim().toLowerCase()))
          ? 12
          : 0) +
        (product.image && product.image !== "/placeholder.svg" ? 6 : -20),
    }))
    .sort((a, b) => b.score - a.score);
  return scored[0]?.product;
};

export const selectMarketFeaturedProduct = (
  products: ProcessedProduct[],
  tab: MarketTab,
  context: MerchandisingContext = {},
) => {
  const ranked = selectMarketProducts(products, tab, context);
  const serverFeatured = context.featuredId && ranked.find((product) => product.id === context.featuredId);
  return serverFeatured || selectFeaturedProduct(ranked, tab);
};

export const selectUnderFifty = (products: ProcessedProduct[]) =>
  products.filter((product) => product.bestPrice > 0 && product.bestPrice < 50);

export const selectCuratorLoved = (products: ProcessedProduct[]) =>
  rankPopular(products.filter((product) => Boolean(product.ownerId)));
/** Suggestion engine used under the home category tabs. */
export interface SuggestionContext {
  reach?: Record<string, number>;
  wishlistIds?: string[];
  recentCategories?: string[];
  recentBrands?: string[];
  recentIds?: string[];
}

export const suggestionCopy: Record<MarketTab, { title: string; why: string }> = {
  "Latest Finds": {
    title: "Fresh picks you might like",
    why: "New arrivals our curators added this week.",
  },
  Looks: {
    title: "Fashion picks for this look",
    why: "Clothing, shoes, bags and beauty that fit the mood.",
  },
  "Most Popular": {
    title: "Most clicked right now",
    why: "Ranked by real reach — the products shoppers open and buy the most.",
  },
  Wellness: {
    title: "Fitness & wellness picks",
    why: "Movement, recovery, sleep and self-care essentials.",
  },
  "For You": {
    title: "Picked for you",
    why: "Based on what you've liked, saved, viewed and clicked.",
  },
};

export const selectTabSuggestions = (
  products: ProcessedProduct[],
  tab: MarketTab,
  context: SuggestionContext = {},
  limit = 6,
) => {
  const reach = context.reach || {};
  const byReach = (list: ProcessedProduct[]) =>
    [...list].sort((a, b) => (reach[b.id] || 0) - (reach[a.id] || 0));

  if (tab === "Most Popular") {
    const withReach = products.filter((product) => (reach[product.id] || 0) > 0);
    const ranked = withReach.length >= limit ? byReach(withReach) : byReach(rankPopular(products));
    return ranked.slice(0, limit);
  }

  if (tab === "Looks") {
    return rankPopular(products.filter((product) => matches(product, fashionTerms))).slice(0, limit);
  }

  if (tab === "Wellness") {
    return rankPopular(products.filter((product) => matches(product, wellnessTerms))).slice(0, limit);
  }

  if (tab === "For You") {
    const saved = new Set(context.wishlistIds || []);
    const seen = new Set(context.recentIds || []);
    const categories = (context.recentCategories || []).map((value) => value.toLowerCase()).filter(Boolean);
    const brands = (context.recentBrands || []).map((value) => value.toLowerCase()).filter(Boolean);
    const signalCategories = new Set([
      ...categories,
      ...products.filter((product) => saved.has(product.id)).map((product) => product.category.toLowerCase()),
    ]);
    const signalBrands = new Set([
      ...brands,
      ...products
        .filter((product) => saved.has(product.id))
        .map((product) => (product.brand || "").toLowerCase())
        .filter(Boolean),
    ]);
    const scored = products
      .filter((product) => !saved.has(product.id) && !seen.has(product.id))
      .map((product) => ({
        product,
        score:
          (signalCategories.has(product.category.toLowerCase()) ? 3 : 0) +
          (product.brand && signalBrands.has(product.brand.toLowerCase()) ? 2 : 0) +
          (reach[product.id] || 0) / 100,
      }))
      .filter((entry) => entry.score > 0)
      .sort((a, b) => b.score - a.score)
      .map((entry) => entry.product);
    return (scored.length ? scored : rankPopular(products)).slice(0, limit);
  }

  return [...products]
    .sort((a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime())
    .slice(0, limit);
};
