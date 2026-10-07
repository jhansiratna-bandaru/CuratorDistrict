import { supabase } from "@/integrations/supabase/client";
import { loadAiPostConfig, renderCaptionTemplate, type AiPostConfig } from "@/lib/aiPostConfig";
import { loadMasterSkill, type MasterSkill, type PostFormat } from "@/lib/aiPostSkills";
import {
  loadWhatsAppConfig,
  parseRecipients,
  type WhatsAppConfig,
} from "@/lib/whatsappConfig";
import { runN8nWorkflows } from "@/lib/n8n";
import { renderOverlayImage } from "@/lib/postImageOverlay";
import { renderSkillSlides, type SlidePlan, type PostRatio } from "@/lib/postSkillRenderer";
import { renderWhatsAppTemplateImage } from "@/lib/whatsappShare";
import { productPageUrl, productShareUrl } from "@/lib/shareUrl";

export interface PostPublishResult {
  instagram: { ok: boolean; message: string };
  pinterest: { ok: boolean; message: string };
  whatsapp?: { ok: boolean; message: string };
}

export interface PreparedPost {
  productId: string;
  cfg: AiPostConfig;
  waCfg: WhatsAppConfig;
  /** Image published to Instagram / Pinterest (overlay-rendered when enabled) */
  mediaUrl: string | null;
  /** Raw product image, used as the base for AI skill creatives */
  baseImageUrl: string | null;
  /** Image attached to the WhatsApp message */
  whatsappImageUrl: string | null;
  caption: string;
  stickerUrl: string;
  title: string;
  /** Destination encoded in the QR overlay (empty when QR is off) */
  qrUrl: string;
}

interface ProductBits {
  title: string;
  imageUrl: string | null;
  price: number | null;
  original: number | null;
  affiliateUrl: string | null;
}

async function loadProduct(productId: string): Promise<ProductBits> {
  const { data } = await supabase
    .from("products")
    .select("title, image_url, platform_listings(price, original_price, affiliate_url)")
    .eq("id", productId)
    .maybeSingle();
  const listing: any = (data as any)?.platform_listings?.[0];
  return {
    title: (data as any)?.title || "",
    imageUrl: (data as any)?.image_url || null,
    price: listing?.price != null ? Number(listing.price) : null,
    original: listing?.original_price != null ? Number(listing.original_price) : null,
    affiliateUrl: listing?.affiliate_url || null,
  };
}

function templateCaption(cfg: AiPostConfig, p: ProductBits) {
  const discount =
    p.price && p.original && p.original > p.price
      ? Math.round(((p.original - p.price) / p.original) * 100)
      : 0;
  return renderCaptionTemplate(cfg.captionTemplate, {
    title: p.title,
    price: p.price != null ? String(p.price) : "",
    original: p.original != null ? String(p.original) : "",
    discount: String(discount),
    cta: cfg.cta,
    hashtags: cfg.hashtags,
  });
}

async function autoCaption(productId: string, cfg: AiPostConfig, fallback: string) {
  try {
    const { data, error } = await supabase.functions.invoke("zernio-push", {
      body: {
        action: "preview_caption",
        product_id: productId,
        platform: cfg.platforms[0] || "instagram",
        ig_format: cfg.igFormat,
        ai_instruction: cfg.aiInstruction || undefined,
      },
    });
    if (error) throw error;
    const caption = (data as any)?.caption;
    return typeof caption === "string" && caption.trim() ? caption : fallback;
  } catch {
    return fallback;
  }
}

/** Stage 1 — build the media + caption so the admin can review and edit them. */
export async function preparePost(productId: string): Promise<PreparedPost> {
  const [cfg, waCfg, prod] = await Promise.all([
    loadAiPostConfig(),
    loadWhatsAppConfig(),
    loadProduct(productId),
  ]);

  const pageUrl = productPageUrl(productId);
  const stickerUrl = cfg.linkStickerEnabled
    ? cfg.linkStickerTarget === "custom" && cfg.linkStickerCustomUrl.trim()
      ? cfg.linkStickerCustomUrl.trim()
      : pageUrl
    : "";

  const qrUrl = cfg.qrEnabled
    ? cfg.qrTarget === "custom" && cfg.qrCustomUrl.trim()
      ? cfg.qrCustomUrl.trim()
      : cfg.qrTarget === "affiliate"
        ? prod.affiliateUrl || productShareUrl(productId)
        : pageUrl
    : undefined;

  let mediaUrl: string | null = null;
  if (prod.imageUrl) {
    mediaUrl =
      (await renderOverlayImage(prod.imageUrl, cfg, {
        title: prod.title,
        link: "curatordistrict.com",
        qrUrl,
      })) || prod.imageUrl;
  }

  const fallback = templateCaption(cfg, prod);
  const caption =
    cfg.captionMode === "template" ? fallback : await autoCaption(productId, cfg, fallback);

  let whatsappImageUrl: string | null = null;
  if (cfg.whatsapp && waCfg.enabled) {
    whatsappImageUrl =
      waCfg.imageMode === "post_image"
        ? mediaUrl
        : waCfg.imageMode === "template"
          ? await renderWhatsAppTemplateImage(waCfg, {
              title: prod.title,
              link: pageUrl,
              imageUrl: prod.imageUrl,
            })
          : productShareUrl(productId);
  }

  return {
    productId,
    cfg,
    waCfg,
    mediaUrl,
    baseImageUrl: prod.imageUrl,
    whatsappImageUrl,
    caption,
    stickerUrl,
    title: prod.title,
    qrUrl: qrUrl || "",
  };
}

/** A creative variant produced from the master skill. */
export interface SkillVariant {
  /** Unique id — one format can produce several variants */
  id: string;
  format: PostFormat;
  /** 1-based variant number within the format */
  variantIndex: number;
  mediaUrls: string[];
  caption: string;
}

/** Last failure reason from the visual generator, surfaced to the UI. */
let lastVisualError = "";

/** Regenerate the slide visual from the product image (+ influencer / style refs) as references. */
async function generateSlideVisual(
  prepared: PreparedPost,
  scene: string,
  styleRefs: string[],
  guidelines: string,
  ratio: PostRatio,
  posterMode = false,
): Promise<string | null> {
  const cfg = prepared.cfg;
  const base = prepared.baseImageUrl || prepared.mediaUrl;
  lastVisualError = "";
  if (!base) {
    lastVisualError = "This product has no image to use as a reference.";
    return null;
  }
  try {
    const { data, error } = await supabase.functions.invoke("generate-post-visual", {
      body: {
        product_image_url: base,
        poster_mode: posterMode,
        influencer_url: cfg.influencerEnabled ? cfg.influencerUrl || undefined : undefined,
        influencer_name: cfg.influencerEnabled ? cfg.influencerName || undefined : undefined,
        influencer_note: cfg.influencerEnabled ? cfg.influencerNote || undefined : undefined,
        style_ref_urls: posterMode ? [] : styleRefs,
        scene: posterMode ? undefined : scene,
        guidelines,
        aspect_ratio: posterMode ? "9:16" : ratio,
        image_model: cfg.imageModel || "nano-banana",
      },
    });

    if (error) {
      lastVisualError = error.message || "Image service unreachable.";
      return null;
    }
    const url = (data as any)?.url;
    if (typeof url === "string" && url) return url;
    lastVisualError = (data as any)?.message || "No image returned.";
    return null;
  } catch (e) {
    lastVisualError = (e as Error)?.message || "Image generation failed.";
    return null;
  }
}



/**
 * Generate the slides + caption for one format, following the single master skill.
 * `styleRefs` are extra reference images picked on the products page (merged with the saved ones).
 */
export async function generatePostVariant(
  prepared: PreparedPost,
  format: PostFormat,
  extraInstruction?: string,
  variantIndex = 1,
  extraStyleRefs: string[] = [],
  master?: MasterSkill,
): Promise<SkillVariant> {
  const skill = master || (await loadMasterSkill());
  const styleRefs = [...skill.styleRefs, ...extraStyleRefs].slice(0, 4);
  const variantNote =
    variantIndex > 1
      ? `This is creative variant #${variantIndex}. Make it clearly different from the other variants: new angle, new hook, different headline structure.`
      : "";
  const cfg = prepared.cfg;
  const personaNote =
    cfg.influencerEnabled && (cfg.influencerName || cfg.influencerNote)
      ? `Brand influencer appearing in the creative: ${cfg.influencerName || "our brand face"}.${
          cfg.influencerNote ? ` Persona notes: ${cfg.influencerNote}.` : ""
        } Write the copy as if this person is presenting the product, and describe in "scene" how she interacts with it.`
      : "";
  const instruction = [cfg.aiInstruction, extraInstruction, personaNote, variantNote]
    .filter((s) => s && String(s).trim())
    .join("\n");

  const label = format === "carousel" ? "Carousel" : "Poster";
  if (format === "poster") {
    const generatedPoster = await generateSlideVisual(
      prepared,
      "",
      [],
      skill.guidelines,
      "9:16",
      true,
    );
    if (!generatedPoster) throw new Error(lastVisualError || "Could not generate the poster");

    const mediaUrls = await renderSkillSlides(
      generatedPoster,
      [{ type: "cover", headline: "" }],
      "#7c3aed",
      {
        logoUrl: cfg.brandLogoEnabled ? cfg.brandLogoUrl || undefined : undefined,
        logoPosition: cfg.brandLogoPosition,
        logoSize: cfg.brandLogoSize,
        qr:
          cfg.qrEnabled && prepared.qrUrl
            ? {
                url: prepared.qrUrl,
                size: cfg.qrSize,
                position: cfg.qrPosition,
                caption: cfg.qrCaption,
                dark: cfg.qrDark,
                light: cfg.qrLight,
                everySlide: true,
              }
            : undefined,
      },
      [],
      "9:16",
    );
    if (!mediaUrls.length) throw new Error("Could not render the poster");
    return {
      id: `${format}-${variantIndex}-${Date.now()}`,
      format,
      variantIndex,
      mediaUrls,
      caption: prepared.caption,
    };
  }

  const { data, error } = await supabase.functions.invoke("ai-post-skill", {
    body: {
      product_id: prepared.productId,
      format,
      guidelines: skill.guidelines,
      slides: skill.carouselSlides,
      style_ref_count: styleRefs.length,
      extra_instruction: instruction || undefined,
    },
  });

  if (error) throw new Error(error.message || `Could not generate the ${label.toLowerCase()}`);
  let slides: SlidePlan[] = Array.isArray((data as any)?.slides) ? (data as any).slides : [];
   if (!slides.length) throw new Error((data as any)?.message || `No slides were returned for the ${label.toLowerCase()}`);


  const baseImage = prepared.baseImageUrl || prepared.mediaUrl;
  const ratio = format === "carousel" ? cfg.carouselRatio : cfg.posterRatio;

  // Regenerate every image-led slide from the product photo as the reference,
  // guided by the master skill (and the influencer / style refs when set).
  const slideImages = await Promise.all(
    slides.map((sl) =>
      sl.type === "text" || sl.type === "cta"
        ? Promise.resolve(null)
        : generateSlideVisual(prepared, sl.scene || sl.headline || "", styleRefs, skill.guidelines, ratio),
    ),
  );


  const mediaUrls = await renderSkillSlides(
    baseImage,
    slides,
    "#7c3aed",
    {
      logoUrl: cfg.brandLogoEnabled ? cfg.brandLogoUrl || undefined : undefined,
      logoPosition: cfg.brandLogoPosition,
      logoSize: cfg.brandLogoSize,
      qr:
        cfg.qrEnabled && prepared.qrUrl
          ? {
              url: prepared.qrUrl,
              size: cfg.qrSize,
              position: cfg.qrPosition,
              caption: cfg.qrCaption,
              dark: cfg.qrDark,
              light: cfg.qrLight,
              everySlide: format !== "carousel",
            }
          : undefined,
    },
    slideImages,
    ratio,
  );

  if (!mediaUrls.length) throw new Error(`Could not render images for the ${label.toLowerCase()}`);

  const aiCaption = (data as any)?.caption;
  const caption =
    typeof aiCaption === "string" && aiCaption.trim()
      ? [aiCaption.trim(), prepared.cfg.hashtags].filter(Boolean).join("\n\n")
      : prepared.caption;

  return {
    id: `${format}-${variantIndex}-${Date.now()}`,
    format,
    variantIndex,
    mediaUrls,
    caption,
  };
}

/** Stage 2 — publish the reviewed media + (possibly edited) caption. */
export async function publishPreparedPost(
  prepared: PreparedPost,
  caption: string,
  opts: { mediaUrls?: string[]; skipSideChannels?: boolean; storyVideoUrl?: string } = {},
): Promise<PostPublishResult> {
  const { cfg, waCfg, productId } = prepared;
  const mediaUrls = opts.mediaUrls?.length ? opts.mediaUrls : null;
  const storyVideoUrl = opts.storyVideoUrl || "";

  const tasks: Promise<any>[] = [
    supabase.functions.invoke("zernio-push", {
      body: {
        action: "push_product",
        product_id: productId,
        platforms: cfg.platforms,
        ig_format: storyVideoUrl ? "story" : mediaUrls && mediaUrls.length > 1 ? "carousel" : cfg.igFormat,
        force_static: !storyVideoUrl,
        media_video_url: storyVideoUrl || undefined,
        media_url: (mediaUrls ? mediaUrls[0] : prepared.mediaUrl) || undefined,
        media_urls: storyVideoUrl ? undefined : mediaUrls || undefined,
        custom_caption: caption,
        skip_already_pushed: cfg.skipAlreadyPushed,
        link_sticker: prepared.stickerUrl
          ? {
              text: (cfg.linkStickerText || "Shop this").replace(/\{title\}/g, prepared.title),
              url: prepared.stickerUrl,
              position: cfg.linkStickerPosition,
            }
          : undefined,
      },
    }),

    cfg.pinterest && !opts.skipSideChannels
      ? supabase.functions.invoke("pinterest-push", {
          body: { action: "create_pin", product_id: productId },
        })
      : Promise.resolve({ data: { success: false, message: "Pinterest disabled in settings" }, error: null }),
  ];

  const wantsWhatsApp = cfg.whatsapp && waCfg.enabled && !opts.skipSideChannels;
  if (wantsWhatsApp) {
    const link = productPageUrl(productId);
    const suffix = (waCfg.captionSuffix || "").replace(/\{link\}/g, link).trim();
    tasks.push(
      supabase.functions.invoke("whatsapp-send", {
        body: {
          to: parseRecipients(waCfg.recipients),
          text: [caption, suffix].filter(Boolean).join("\n\n"),
          image_url: (mediaUrls ? mediaUrls[0] : prepared.whatsappImageUrl) || undefined,
        },
      }),
    );
  }

  const settled = await Promise.allSettled(tasks);

  const read = (r: PromiseSettledResult<any> | undefined, label: string) => {
    if (!r) return { ok: false, message: `${label} not configured` };
    if (r.status === "rejected") return { ok: false, message: `${label} failed` };
    const { data, error } = r.value as { data: any; error: any };
    if (error) return { ok: false, message: error.message || `${label} failed` };
    const ok = !!data?.success && (data.pushed === undefined || data.pushed > 0);
    return { ok, message: data?.message || (ok ? `Published to ${label}` : `${label} not configured`) };
  };

  runN8nWorkflows("on_publish", productId).catch(() => {});

  return {
    instagram: read(settled[0], "Instagram"),
    pinterest: read(settled[1], "Pinterest"),
    whatsapp: wantsWhatsApp ? read(settled[2], "WhatsApp") : undefined,
  };
}

/** Backwards-compatible one-shot publish (no review step). */
export async function aiPostAndPublish(productId: string): Promise<PostPublishResult> {
  const prepared = await preparePost(productId);
  return publishPreparedPost(prepared, prepared.caption);
}
