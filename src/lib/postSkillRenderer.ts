import QRCode from "qrcode";
import { upload } from "@/lib/postImageOverlay";

export type SlideType = "cover" | "text" | "cta" | "before_after" | "use_case";

export interface SlidePlan {
  type: SlideType;
  headline: string;
  body?: string;
  bullets?: string[];
  /** Before & After labels */
  before?: string;
  after?: string;
  badge?: string;
  /** Photographic art direction used when the AI generates the slide visual */
  scene?: string;
}

export type PostRatio = "1:1" | "4:5" | "3:4" | "9:16";

export const RATIO_SIZES: Record<PostRatio, { w: number; h: number }> = {
  "1:1": { w: 1080, h: 1080 },
  "4:5": { w: 1080, h: 1350 },
  "3:4": { w: 1080, h: 1440 },
  "9:16": { w: 1080, h: 1920 },
};

/** Canvas dimensions for the slide currently being drawn. */
let S = 1080; // width
let H = 1080; // height

function loadImage(src: string) {
  return new Promise<HTMLImageElement>((resolve, reject) => {
    const i = new Image();
    i.crossOrigin = "anonymous";
    i.onload = () => resolve(i);
    i.onerror = () => reject(new Error("image load failed"));
    i.src = src;
  });
}

function cover(ctx: CanvasRenderingContext2D, img: HTMLImageElement, x: number, y: number, w: number, h: number) {
  const scale = Math.max(w / img.width, h / img.height);
  const dw = img.width * scale;
  const dh = img.height * scale;
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();
  ctx.drawImage(img, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh);
  ctx.restore();
}

/**
 * Draw the whole image without cropping (letterbox) on top of a blurred,
 * cover-scaled copy of itself so the frame stays fully filled.
 * If the aspect ratios are within 2% we simply cover — no visible letterbox.
 */
function fitNoCrop(ctx: CanvasRenderingContext2D, img: HTMLImageElement, x: number, y: number, w: number, h: number) {
  const imgRatio = img.width / img.height;
  const boxRatio = w / h;
  if (Math.abs(imgRatio - boxRatio) / boxRatio < 0.02) {
    cover(ctx, img, x, y, w, h);
    return;
  }
  // blurred backdrop
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();
  ctx.filter = "blur(48px) brightness(0.75)";
  const cs = Math.max(w / img.width, h / img.height) * 1.15;
  ctx.drawImage(img, x + (w - img.width * cs) / 2, y + (h - img.height * cs) / 2, img.width * cs, img.height * cs);
  ctx.filter = "none";
  // contained image
  const s = Math.min(w / img.width, h / img.height);
  const dw = img.width * s;
  const dh = img.height * s;
  ctx.drawImage(img, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh);
  ctx.restore();
}


function wrapLines(ctx: CanvasRenderingContext2D, text: string, maxW: number, max = 5) {
  const out: string[] = [];
  for (const para of (text || "").split("\n")) {
    let line = "";
    for (const word of para.split(/\s+/).filter(Boolean)) {
      const test = line ? `${line} ${word}` : word;
      if (ctx.measureText(test).width > maxW && line) {
        out.push(line);
        line = word;
      } else line = test;
    }
    if (line) out.push(line);
  }
  return out.slice(0, max);
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawHeadlineBand(
  ctx: CanvasRenderingContext2D,
  headline: string,
  body: string | undefined,
  accent: string,
) {
  const pad = 64;
  ctx.font = "700 68px Georgia, 'Times New Roman', serif";
  const hLines = wrapLines(ctx, headline, S - pad * 2, 3);
  ctx.font = "500 38px Inter, Helvetica, Arial, sans-serif";
  const bLines = body ? wrapLines(ctx, body, S - pad * 2, 3) : [];
  const bandH = hLines.length * 82 + (bLines.length ? bLines.length * 50 + 18 : 0) + 84;
  const top = H - bandH;

  const grad = ctx.createLinearGradient(0, top - 90, 0, H);
  grad.addColorStop(0, "rgba(12,10,14,0)");
  grad.addColorStop(0.35, "rgba(12,10,14,0.82)");
  grad.addColorStop(1, "rgba(12,10,14,0.96)");
  ctx.fillStyle = grad;
  ctx.fillRect(0, top - 90, S, bandH + 90);

  let y = top + 48;
  ctx.textAlign = "left";
  ctx.textBaseline = "top";
  ctx.fillStyle = "#ffffff";
  ctx.font = "700 68px Georgia, 'Times New Roman', serif";
  hLines.forEach((l) => {
    ctx.fillText(l, pad, y);
    y += 82;
  });
  if (bLines.length) {
    y += 12;
    ctx.fillStyle = "rgba(255,255,255,0.82)";
    ctx.font = "500 38px Inter, Helvetica, Arial, sans-serif";
    bLines.forEach((l) => {
      ctx.fillText(l, pad, y);
      y += 50;
    });
  }
  ctx.fillStyle = accent;
  ctx.fillRect(pad, top + 18, 96, 8);
}

function drawBadge(ctx: CanvasRenderingContext2D, label: string, accent: string) {
  if (!label) return;
  ctx.font = "700 30px Inter, Helvetica, Arial, sans-serif";
  const w = ctx.measureText(label).width + 56;
  roundRect(ctx, 56, 56, w, 66, 33);
  ctx.fillStyle = accent;
  ctx.fill();
  ctx.fillStyle = "#ffffff";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(label, 56 + w / 2, 90);
}

function paperBackground(ctx: CanvasRenderingContext2D) {
  const g = ctx.createLinearGradient(0, 0, S, H);
  g.addColorStop(0, "#faf7f2");
  g.addColorStop(1, "#efe7dc");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, S, H);
}

function drawTextSlide(ctx: CanvasRenderingContext2D, slide: SlidePlan, accent: string, thumb?: HTMLImageElement) {
  paperBackground(ctx);
  if (thumb) {
    ctx.save();
    ctx.globalAlpha = 0.14;
    cover(ctx, thumb, 0, 0, S, H);
    ctx.restore();
  }
  const pad = 88;
  ctx.fillStyle = accent;
  ctx.fillRect(pad, 150, 110, 9);

  ctx.textAlign = "left";
  ctx.textBaseline = "top";
  ctx.fillStyle = "#14100f";
  ctx.font = "700 76px Georgia, 'Times New Roman', serif";
  let y = 208;
  wrapLines(ctx, slide.headline, S - pad * 2, 4).forEach((l) => {
    ctx.fillText(l, pad, y);
    y += 92;
  });

  const lines = slide.bullets?.length ? slide.bullets : slide.body ? [slide.body] : [];
  y += 30;
  ctx.font = "500 40px Inter, Helvetica, Arial, sans-serif";
  ctx.fillStyle = "rgba(20,16,15,0.75)";
  lines.slice(0, 5).forEach((raw) => {
    wrapLines(ctx, raw, S - pad * 2 - 40, 3).forEach((l, i) => {
      if (i === 0 && slide.bullets?.length) {
        ctx.fillStyle = accent;
        ctx.beginPath();
        ctx.arc(pad + 10, y + 22, 8, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "rgba(20,16,15,0.75)";
      }
      ctx.fillText(l, pad + (slide.bullets?.length ? 42 : 0), y);
      y += 54;
    });
    y += 14;
  });
}

function drawBeforeAfter(ctx: CanvasRenderingContext2D, slide: SlidePlan, img: HTMLImageElement, accent: string) {
  const half = S / 2;
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, S, H);

  // left = before (desaturated)
  ctx.save();
  ctx.filter = "grayscale(1) brightness(0.82)";
  cover(ctx, img, 0, 0, half, H);
  ctx.restore();
  // right = after
  cover(ctx, img, half, 0, half, H);

  ctx.fillStyle = "#ffffff";
  ctx.fillRect(half - 4, 0, 8, H);

  const label = (text: string, cx: number, bg: string, fg: string) => {
    if (!text) return;
    ctx.font = "700 34px Inter, Helvetica, Arial, sans-serif";
    const lines = wrapLines(ctx, text, half - 90, 3);
    const boxH = lines.length * 46 + 52;
    const boxW = half - 72;
    const y = H - boxH - 200;
    roundRect(ctx, cx - boxW / 2, y, boxW, boxH, 26);
    ctx.fillStyle = bg;
    ctx.fill();
    ctx.fillStyle = fg;
    ctx.textAlign = "center";
    ctx.textBaseline = "top";
    lines.forEach((l, i) => ctx.fillText(l, cx, y + 26 + i * 46));
  };
  label(slide.before || "Before", half / 2, "rgba(20,16,15,0.85)", "#ffffff");
  label(slide.after || "After", half + half / 2, accent, "#ffffff");

  drawHeadlineBand(ctx, slide.headline, slide.body, accent);
}

export interface QrKit {
  url: string;
  /** % of image width */
  size?: number;
  position?: "top-left" | "top-right" | "bottom-left" | "bottom-right" | "center";
  caption?: string;
  dark?: string;
  light?: string;
  /** draw on every slide instead of only the last one */
  everySlide?: boolean;
}

export interface BrandKit {
  logoUrl?: string;
  logoPosition?: "top-left" | "top-right" | "bottom-left" | "bottom-right";
  /** % of image width */
  logoSize?: number;
  qr?: QrKit;
}

function drawLogo(ctx: CanvasRenderingContext2D, logo: HTMLImageElement, kit: BrandKit) {
  const w = (S * Math.min(30, Math.max(6, kit.logoSize || 14))) / 100;
  const h = (logo.height / logo.width) * w;
  const m = 46;
  const pos = kit.logoPosition || "top-right";
  const x = pos.endsWith("right") ? S - w - m : m;
  const y = pos.startsWith("top") ? m : H - h - m;
  ctx.save();
  ctx.shadowColor = "rgba(0,0,0,0.35)";
  ctx.shadowBlur = 18;
  ctx.drawImage(logo, x, y, w, h);
  ctx.restore();
}

/** QR badge encoding the destination URL, matching the Post Settings styling. */
async function drawQrBadge(ctx: CanvasRenderingContext2D, qr: QrKit) {
  const pct = Math.min(35, Math.max(8, qr.size || 18));
  const qrSize = Math.round((S * pct) / 100);
  const dataUrl = await QRCode.toDataURL(qr.url, {
    margin: 1,
    width: qrSize * 2,
    color: { dark: qr.dark || "#111111", light: qr.light || "#ffffff" },
  });
  const img = await loadImage(dataUrl).catch(() => null);
  if (!img) return;

  const pad = Math.round(qrSize * 0.09);
  const caption = (qr.caption || "").trim();
  const capH = caption ? Math.round(qrSize * 0.22) : 0;
  const boxW = qrSize + pad * 2;
  const boxH = qrSize + pad * 2 + capH;
  const m = Math.round(S * 0.045);
  const pos = qr.position || "bottom-right";
  const x = pos === "center" ? (S - boxW) / 2 : pos.endsWith("right") ? S - boxW - m : m;
  const y =
    pos === "center" ? (H - boxH) / 2 : pos.startsWith("top") ? m : H - boxH - m - Math.round(H * 0.02);

  ctx.save();
  ctx.shadowColor = "rgba(0,0,0,0.35)";
  ctx.shadowBlur = 24;
  roundRect(ctx, x, y, boxW, boxH, Math.round(qrSize * 0.12));
  ctx.fillStyle = qr.light || "#ffffff";
  ctx.fill();
  ctx.restore();
  ctx.drawImage(img, x + pad, y + pad, qrSize, qrSize);
  if (caption) {
    ctx.fillStyle = qr.dark || "#111111";
    ctx.font = `600 ${Math.round(capH * 0.62)}px Inter, system-ui, sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(caption, x + boxW / 2, y + pad + qrSize + capH / 2, boxW - pad);
    ctx.textAlign = "left";
    ctx.textBaseline = "alphabetic";
  }
}


/** Render a set of AI-planned slides into uploaded 1080×1080 images. */
export async function renderSkillSlides(
  baseImageUrl: string | null,
  slides: SlidePlan[],
  accent = "#7c3aed",
  brand: BrandKit = {},
  /** Optional AI-generated visual per slide (same order as `slides`) */
  slideImages: (string | null)[] = [],
  ratio: PostRatio = "1:1",
): Promise<string[]> {
  const size = RATIO_SIZES[ratio] || RATIO_SIZES["1:1"];
  const [baseImg, logo, ...perSlide] = await Promise.all([
    baseImageUrl ? loadImage(baseImageUrl).catch(() => null) : Promise.resolve(null),
    brand.logoUrl ? loadImage(brand.logoUrl).catch(() => null) : Promise.resolve(null),
    ...slides.map((_, i) =>
      slideImages[i] ? loadImage(slideImages[i] as string).catch(() => null) : Promise.resolve(null),
    ),
  ]);
  const urls: string[] = [];

  for (let si = 0; si < slides.length; si++) {
    const slide = slides[si];
    const img = perSlide[si] || baseImg;
    S = size.w;
    H = size.h;
    const canvas = document.createElement("canvas");
    canvas.width = S;
    canvas.height = H;
    const ctx = canvas.getContext("2d");
    if (!ctx) continue;

    const isImageSlide = slide.type === "cover" || slide.type === "use_case";

    if (slide.type === "before_after" && img) {
      drawBeforeAfter(ctx, slide, img, accent);
    } else if (isImageSlide && img) {
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, S, H);
      fitNoCrop(ctx, img, 0, 0, S, H);
      drawBadge(ctx, slide.badge || "", accent);
      if (!slide.headline.trim() && !slide.body?.trim() && !slide.bullets?.length) {
        // The poster image model already produced the finished composition.
      } else if (slide.bullets?.length) {
        drawHeadlineBand(ctx, slide.headline, slide.bullets.join(" · "), accent);
      } else {
        drawHeadlineBand(ctx, slide.headline, slide.body, accent);
      }
    } else {
      drawTextSlide(ctx, slide, accent, img || undefined);
    }

    if (logo) drawLogo(ctx, logo, brand);
    if (brand.qr?.url && (brand.qr.everySlide || si === slides.length - 1)) {
      await drawQrBadge(ctx, brand.qr);
    }


    const url = await upload(canvas);
    if (url) urls.push(url);
  }

  return urls;
}

