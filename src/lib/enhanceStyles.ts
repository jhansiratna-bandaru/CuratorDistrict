/**
 * Image enhancement style presets shared by the admin AI assistant,
 * the admin add-product forms and the Chrome extension.
 */
export type EnhanceStyle = {
  id: string;
  label: string;
  prompt: string;
};

const KEEP =
  "Keep the product identical — same shape, colour, materials, branding and details, clearly the hero of the frame. Sharp focus on the product. No text overlays, no watermarks, no collage, no distorted or duplicated product.";

export const ENHANCE_STYLES: EnhanceStyle[] = [
  {
    id: "lifestyle",
    label: "Lifestyle / in-use",
    prompt: `Lifestyle in-use editorial photograph of this exact product. Place it in a realistic, aspirational real-world setting where it is actually being used or naturally styled (sunlit home interior, kitchen counter, desk, bathroom shelf or outdoor scene matching the product's purpose). Natural window light, soft shadows, shallow depth of field, tasteful props, warm inviting magazine-quality colour grade. ${KEEP}`,
  },
  {
    id: "inhand",
    label: "In-hand",
    prompt: `Realistic photo of this exact product held naturally in a person's hand, close-up framing that shows true scale. Clean softly blurred background, natural daylight, well-groomed hands, authentic lifestyle feel. ${KEEP}`,
  },
  {
    id: "studio",
    label: "Clean studio hero",
    prompt: `Premium studio hero shot of this exact product on a seamless neutral background. Soft diffused three-point lighting, gentle contact shadow, crisp e-commerce clarity, balanced colours. ${KEEP}`,
  },
  {
    id: "minimal",
    label: "Minimal white cut-out",
    prompt: `Clean cut-out product photo on a pure white background with a subtle soft shadow underneath. Even lighting, no props, marketplace-ready framing. ${KEEP}`,
  },
  {
    id: "editorial",
    label: "Editorial / luxury",
    prompt: `High-end editorial magazine still life of this exact product. Sculptural composition, dramatic directional light, rich shadows, muted luxury palette, stone/linen/glass textures, generous negative space. ${KEEP}`,
  },
  {
    id: "flatlay",
    label: "Flat-lay styled",
    prompt: `Top-down flat-lay of this exact product styled on a tactile surface (linen, marble or light wood) with a few tasteful complementary props. Even natural light, soft shadows, balanced symmetrical composition. ${KEEP}`,
  },
  {
    id: "seasonal",
    label: "Seasonal / festive",
    prompt: `Warm festive seasonal scene featuring this exact product as a gift-worthy hero. Cozy lighting, bokeh string lights, subtle seasonal decor and textures, inviting holiday colour grade. ${KEEP}`,
  },
  {
    id: "cleanup",
    label: "Light clean-up only",
    prompt: `Retouch this exact product photo only: improve lighting, remove background clutter and noise, correct white balance and sharpen details. Do not restyle or re-stage the scene. ${KEEP}`,
  },
];

export const DEFAULT_ENHANCE_STYLE = "lifestyle";

export const promptForStyle = (id?: string | null): string =>
  (ENHANCE_STYLES.find((s) => s.id === id) || ENHANCE_STYLES[0]).prompt;
