import { supabase } from "@/integrations/supabase/client";
import type { PostRatio } from "@/lib/postSkillRenderer";

export type IgFormat = "static" | "reel" | "story" | "carousel";

export interface AiPostConfig {
  /** Social platforms pushed through Zernio */
  platforms: string[];
  /** Also create a Pinterest pin */
  pinterest: boolean;
  /** Instagram media format for the push */
  igFormat: IgFormat;
  /** "auto" = AI/default caption, "template" = use the caption template below */
  captionMode: "auto" | "template";
  captionTemplate: string;
  hashtags: string;
  cta: string;
  /** Extra AI instruction applied when captionMode = auto */
  aiInstruction: string;
  /** Skip products already pushed to that platform */
  skipAlreadyPushed: boolean;
  /** On-image text overlay */
  overlayEnabled: boolean;
  overlayText: string;
  overlayPosition: "top" | "middle" | "bottom";
  overlayColor: string;
  overlayBg: string;
  overlayOpacity: number;
  /** Tappable link sticker (Instagram Story) + sticker pill drawn on the image */
  linkStickerEnabled: boolean;
  linkStickerText: string;
  /** Where the sticker points: the product page on the site, or a custom URL */
  linkStickerTarget: "product" | "custom";
  linkStickerCustomUrl: string;
  linkStickerPosition: "top" | "middle" | "bottom";
  linkStickerColor: string;
  linkStickerBg: string;
  /** QR code drawn on the image encoding the destination URL */
  qrEnabled: boolean;
  qrTarget: "product" | "affiliate" | "custom";
  qrCustomUrl: string;
  qrPosition: "top-left" | "top-right" | "bottom-left" | "bottom-right" | "center";
  /** QR size as % of the image width (8–35) */
  qrSize: number;
  qrCaption: string;
  qrDark: string;
  qrLight: string;
  /** Also send to WhatsApp through WaSender */
  whatsapp: boolean;
  /** How many creative variants each master skill generates (1–5) */
  variantCount: number;
  /** Canvas aspect ratio for generated carousel slides */
  carouselRatio: PostRatio;
  /** Canvas aspect ratio for generated posters / reel-style stills */
  posterRatio: PostRatio;
  /** Image engine used to generate poster / carousel visuals */
  imageModel: "nano-banana" | "openai";
  /** Brand kit — logo stamped on generated posters / carousels */
  brandLogoEnabled: boolean;
  brandLogoUrl: string;
  brandLogoPosition: "top-left" | "top-right" | "bottom-left" | "bottom-right";
  /** Logo width as % of the image width (6–30) */
  brandLogoSize: number;
  /** Brand influencer / face used in generated creatives */
  influencerEnabled: boolean;
  influencerUrl: string;
  influencerName: string;
  /** Where the cut-out influencer sits on image slides */
  influencerPosition: "left" | "right";
  /** Influencer height as % of the image height (30–100) */
  influencerSize: number;
  /** Extra guidance the AI gets about the brand persona */
  influencerNote: string;
}




export const AI_POST_CONFIG_KEY = "ai_post_config";

export const DEFAULT_AI_POST_CONFIG: AiPostConfig = {
  platforms: ["instagram"],
  pinterest: true,
  igFormat: "static",
  captionMode: "auto",
  captionTemplate:
    "{title}\n\nNow {price} (was {original}, {discount}% off).\n{cta}\n\n{hashtags}",
  hashtags: "#curatordistrict #dailydeals #shopping",
  cta: "Comment 'LINK' and we'll DM you the details.",
  aiInstruction: "",
  skipAlreadyPushed: false,
  overlayEnabled: true,
  overlayText: "curatordistrict.com",
  overlayPosition: "bottom",
  overlayColor: "#ffffff",
  overlayBg: "#111111",
  overlayOpacity: 0.55,
  linkStickerEnabled: true,
  linkStickerText: "Shop this",
  linkStickerTarget: "product",
  linkStickerCustomUrl: "",
  linkStickerPosition: "bottom",
  linkStickerColor: "#111111",
  linkStickerBg: "#ffffff",
  qrEnabled: false,
  qrTarget: "product",
  qrCustomUrl: "",
  qrPosition: "bottom-right",
  qrSize: 18,
  qrCaption: "Scan to shop",
  qrDark: "#111111",
  qrLight: "#ffffff",
  whatsapp: false,
  variantCount: 2,
  carouselRatio: "4:5",
  posterRatio: "9:16",
  imageModel: "nano-banana",
  brandLogoEnabled: false,
  brandLogoUrl: "",
  brandLogoPosition: "top-right",
  brandLogoSize: 14,
  influencerEnabled: false,
  influencerUrl: "",
  influencerName: "",
  influencerPosition: "right",
  influencerSize: 78,
  influencerNote: "",
};




export async function loadAiPostConfig(): Promise<AiPostConfig> {
  const { data } = await supabase
    .from("admin_settings")
    .select("value")
    .eq("key", AI_POST_CONFIG_KEY)
    .maybeSingle();
  if (!data?.value) return DEFAULT_AI_POST_CONFIG;
  try {
    return { ...DEFAULT_AI_POST_CONFIG, ...JSON.parse(data.value) };
  } catch {
    return DEFAULT_AI_POST_CONFIG;
  }
}

export async function saveAiPostConfig(cfg: AiPostConfig) {
  const { error } = await supabase
    .from("admin_settings")
    .upsert({ key: AI_POST_CONFIG_KEY, value: JSON.stringify(cfg) }, { onConflict: "key" });
  if (error) throw error;
}

/** Fill {title} {price} {original} {discount} {cta} {hashtags} tokens. */
export function renderCaptionTemplate(
  template: string,
  vars: { title: string; price: string; original: string; discount: string; cta: string; hashtags: string },
) {
  return template
    .replace(/\{title\}/g, vars.title)
    .replace(/\{price\}/g, vars.price)
    .replace(/\{original\}/g, vars.original)
    .replace(/\{discount\}/g, vars.discount)
    .replace(/\{cta\}/g, vars.cta)
    .replace(/\{hashtags\}/g, vars.hashtags)
    .trim();
}
