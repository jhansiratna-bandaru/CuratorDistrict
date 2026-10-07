/**
 * Pre-defined shop templates. Curators pick one; each template controls
 * banner layout, typography weights, and accent tone on the SubshopPage.
 */
export type ShopTemplateId = "editorial" | "boutique" | "studio" | "beige";

export interface ShopTemplate {
  id: ShopTemplateId;
  name: string;
  description: string;
  preview: string; // gradient preview for the picker
  accent: string; // default accent HSL
  bannerBg: string; // tailwind classes for banner background
  headingFont: "display" | "serif";
  vibe: string;
}

export const SHOP_TEMPLATES: ShopTemplate[] = [
  {
    id: "editorial",
    name: "Editorial",
    description: "Clean magazine feel — big headline, soft pastel banner, violet accents.",
    preview: "linear-gradient(135deg, #f5ecff 0%, #ffe6f0 60%, #fff5e6 100%)",
    accent: "253 78% 60%",
    bannerBg: "bg-gradient-to-br from-[#f5ecff] via-[#ffe6f0] to-[#fff5e6]",
    headingFont: "display",
    vibe: "Curator-first, elegant",
  },
  {
    id: "boutique",
    name: "Boutique",
    description: "Warm blush + cream. Ideal for lifestyle & baby / beauty shops.",
    preview: "linear-gradient(135deg, #fbe6e0 0%, #f7d9ce 60%, #fff2ec 100%)",
    accent: "12 78% 62%",
    bannerBg: "bg-gradient-to-br from-[#fbe6e0] via-[#f7d9ce] to-[#fff2ec]",
    headingFont: "display",
    vibe: "Soft, welcoming",
  },
  {
    id: "studio",
    name: "Studio",
    description: "High-contrast ink & white. Best for tech, gadgets, minimalists.",
    preview: "linear-gradient(135deg, #0f0f1a 0%, #1e1e2e 60%, #2a2a3d 100%)",
    accent: "253 78% 60%",
    bannerBg: "bg-gradient-to-br from-slate-900 via-slate-800 to-slate-900 text-white",
    headingFont: "display",
    vibe: "Modern, bold",
  },
  {
    id: "beige",
    name: "Beige Aesthetic",
    description: "Ivory, sand, espresso. The original editorial look.",
    preview: "linear-gradient(135deg, #f5efe4 0%, #e9dec8 60%, #d9c9a8 100%)",
    accent: "32 45% 42%",
    bannerBg: "bg-gradient-to-br from-[#f5efe4] via-[#ece0c8] to-[#e0d0aa]",
    headingFont: "serif",
    vibe: "Warm, timeless",
  },
];

export const getShopTemplate = (id: string | null | undefined): ShopTemplate =>
  SHOP_TEMPLATES.find((t) => t.id === id) ?? SHOP_TEMPLATES[0];
