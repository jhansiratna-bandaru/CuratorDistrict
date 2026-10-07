/**
 * Known affiliate brands used by the Badges editor. Each brand maps to a
 * favicon-serviced logo so we don't ship image assets. `label` is the badge
 * text stored in `subadmin_profiles.badges` when the curator picks a store.
 */
export type BadgeBrand = {
  id: string;
  name: string;
  domain: string;
  label: string; // default badge text
};

export const BADGE_BRANDS: BadgeBrand[] = [
  { id: "amazon", name: "Amazon", domain: "amazon.com", label: "Amazon Associate" },
  { id: "walmart", name: "Walmart", domain: "walmart.com", label: "Walmart Creator" },
  { id: "target", name: "Target", domain: "target.com", label: "Target Partner" },
  { id: "ebay", name: "eBay", domain: "ebay.com", label: "eBay Partner" },
  { id: "etsy", name: "Etsy", domain: "etsy.com", label: "Etsy Affiliate" },
  { id: "bestbuy", name: "Best Buy", domain: "bestbuy.com", label: "Best Buy Affiliate" },
  { id: "flipkart", name: "Flipkart", domain: "flipkart.com", label: "Flipkart Affiliate" },
  { id: "myntra", name: "Myntra", domain: "myntra.com", label: "Myntra Partner" },
  { id: "ajio", name: "Ajio", domain: "ajio.com", label: "Ajio Partner" },
  { id: "nykaa", name: "Nykaa", domain: "nykaa.com", label: "Nykaa Affiliate" },
  { id: "shopify", name: "Shopify", domain: "shopify.com", label: "Shopify Store" },
  { id: "sephora", name: "Sephora", domain: "sephora.com", label: "Sephora Squad" },
];

export const logoFor = (domain: string, sz = 64) =>
  `https://www.google.com/s2/favicons?domain=${domain}&sz=${sz}`;

/** Stored badge format: "brand:<id>" for store badges, plain string for custom. */
export const parseBadge = (b: string): { brand?: BadgeBrand; text: string } => {
  if (b.startsWith("brand:")) {
    const id = b.slice(6);
    const brand = BADGE_BRANDS.find((x) => x.id === id);
    if (brand) return { brand, text: brand.label };
  }
  return { text: b };
};
