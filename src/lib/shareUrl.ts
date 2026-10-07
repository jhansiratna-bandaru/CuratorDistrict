// Centralized helper for building public-facing product / share URLs.
//
// `productPageUrl` → the in-app SPA route on the brand custom domain.
//   Used for "View product" navigations that stay on the website.
//
// `productShareUrl` → the share-product edge function URL.
//   Used whenever a link is shared externally (WhatsApp, Facebook, X,
//   Pinterest, copy-link, etc.). The edge function:
//     • Returns rich Open Graph tags + a composed image to social
//       crawlers (so previews show product image, price, discount).
//     • 302-redirects real users to the affiliate deal URL immediately.
//
// This split is required because WhatsApp / FB scrape the URL with
// their own bot — and the SPA index.html has only generic site meta,
// so previews would otherwise just show the website description.

const SUPABASE_PROJECT_REF =
  (import.meta as any).env?.VITE_SUPABASE_PROJECT_ID ||
  "enynfmlvgwnnnoveovni";

export const PUBLIC_SITE_URL = "https://www.curatordistrict.com";

export const productPageUrl = (productId: string) =>
  `${PUBLIC_SITE_URL}/product/${productId}`;

export const productShareUrl = (productId: string) =>
  `https://${SUPABASE_PROJECT_REF}.supabase.co/functions/v1/share-product?id=${productId}&v=3`;
