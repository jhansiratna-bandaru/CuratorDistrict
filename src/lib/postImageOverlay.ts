import { supabase } from "@/integrations/supabase/client";
import type { AiPostConfig } from "@/lib/aiPostConfig";
import QRCode from "qrcode";

/** Draw a text overlay (headline + link line) and/or a link sticker pill onto a square 1080 canvas. */
export async function renderOverlayImage(
  imageUrl: string,
  cfg: AiPostConfig,
  vars: { title: string; link: string; qrUrl?: string },
): Promise<string | null> {
  if (!cfg.overlayEnabled && !cfg.linkStickerEnabled && !cfg.qrEnabled) return null;
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const i = new Image();
      i.crossOrigin = "anonymous";
      i.onload = () => resolve(i);
      i.onerror = () => reject(new Error("image load failed"));
      i.src = imageUrl;
    });

    const S = 1080;
    const canvas = document.createElement("canvas");
    canvas.width = S;
    canvas.height = S;
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;

    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, S, S);

    // cover-fit the product image
    const scale = Math.max(S / img.width, S / img.height);
    const w = img.width * scale;
    const h = img.height * scale;
    ctx.drawImage(img, (S - w) / 2, (S - h) / 2, w, h);

    const text = cfg.overlayEnabled
      ? (cfg.overlayText || "")
          .replace(/\{title\}/g, vars.title)
          .replace(/\{link\}/g, vars.link)
          .trim()
      : "";

    let bandTop: number | null = null;
    let bandH = 0;
    if (text) {
      const lines = wrap(ctx, text, S - 120, 56);
      const lineH = 68;
      bandH = lines.length * lineH + 56;
      bandTop =
        cfg.overlayPosition === "top" ? 0 :
        cfg.overlayPosition === "middle" ? (S - bandH) / 2 :
        S - bandH;

      ctx.fillStyle = hexToRgba(cfg.overlayBg, cfg.overlayOpacity);
      ctx.fillRect(0, bandTop, S, bandH);

      ctx.fillStyle = cfg.overlayColor;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.font = "600 56px Inter, Helvetica, Arial, sans-serif";
      lines.forEach((l, i) => ctx.fillText(l, S / 2, bandTop! + 28 + lineH / 2 + i * lineH));
    }

    if (cfg.linkStickerEnabled) {
      const label = (cfg.linkStickerText || "Shop this")
        .replace(/\{title\}/g, vars.title)
        .replace(/\{link\}/g, vars.link)
        .trim();
      if (label) drawStickerPill(ctx, S, label, cfg, bandTop, bandH);
    }

    if (cfg.qrEnabled && vars.qrUrl) {
      await drawQr(ctx, S, vars.qrUrl, cfg);
    }

    return await upload(canvas);
  } catch {
    return null;
  }
}

/** QR code badge encoding the destination URL, placed per Post Settings. */
async function drawQr(ctx: CanvasRenderingContext2D, S: number, url: string, cfg: AiPostConfig) {
  const pct = Math.min(35, Math.max(8, cfg.qrSize || 18));
  const qrSize = Math.round((S * pct) / 100);
  const dataUrl = await QRCode.toDataURL(url, {
    margin: 1,
    width: qrSize * 2,
    color: { dark: cfg.qrDark || "#111111", light: cfg.qrLight || "#ffffff" },
  });
  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const i = new Image();
    i.onload = () => resolve(i);
    i.onerror = () => reject(new Error("qr load failed"));
    i.src = dataUrl;
  });

  const pad = Math.round(qrSize * 0.09);
  const caption = (cfg.qrCaption || "").trim();
  const capH = caption ? Math.round(qrSize * 0.22) : 0;
  const boxW = qrSize + pad * 2;
  const boxH = qrSize + pad * 2 + capH;
  const m = Math.round(S * 0.05);

  const pos = cfg.qrPosition || "bottom-right";
  const x =
    pos === "center" ? (S - boxW) / 2 : pos.endsWith("left") ? m : S - boxW - m;
  const y =
    pos === "center" ? (S - boxH) / 2 : pos.startsWith("top") ? m : S - boxH - m;

  ctx.save();
  ctx.shadowColor = "rgba(0,0,0,0.25)";
  ctx.shadowBlur = 24;
  ctx.shadowOffsetY = 6;
  roundRect(ctx, x, y, boxW, boxH, Math.round(qrSize * 0.12));
  ctx.fillStyle = cfg.qrLight || "#ffffff";
  ctx.fill();
  ctx.restore();

  ctx.drawImage(img, x + pad, y + pad, qrSize, qrSize);

  if (caption) {
    ctx.fillStyle = cfg.qrDark || "#111111";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = `700 ${Math.round(capH * 0.62)}px Inter, Helvetica, Arial, sans-serif`;
    ctx.fillText(caption, x + boxW / 2, y + pad + qrSize + capH / 2, boxW - pad);
  }
}

/** Instagram-style rounded "link sticker" pill with a link glyph. */
function drawStickerPill(
  ctx: CanvasRenderingContext2D,
  S: number,
  label: string,
  cfg: AiPostConfig,
  bandTop: number | null,
  bandH: number,
) {
  const fontSize = 44;
  ctx.font = `700 ${fontSize}px Inter, Helvetica, Arial, sans-serif`;
  const padX = 40;
  const iconW = 46;
  const textW = Math.min(ctx.measureText(label).width, S - 260);
  const pillW = Math.min(textW + iconW + padX * 2, S - 120);
  const pillH = 104;
  const x = (S - pillW) / 2;

  let y =
    cfg.linkStickerPosition === "top" ? 72 :
    cfg.linkStickerPosition === "middle" ? (S - pillH) / 2 :
    S - pillH - 72;

  // avoid colliding with the text band
  if (bandTop !== null) {
    const bandBottom = bandTop + bandH;
    const overlaps = y < bandBottom && y + pillH > bandTop;
    if (overlaps) {
      y = bandTop > S / 2 ? Math.max(24, bandTop - pillH - 32) : Math.min(S - pillH - 24, bandBottom + 32);
    }
  }

  ctx.save();
  ctx.shadowColor = "rgba(0,0,0,0.28)";
  ctx.shadowBlur = 28;
  ctx.shadowOffsetY = 8;
  roundRect(ctx, x, y, pillW, pillH, pillH / 2);
  ctx.fillStyle = cfg.linkStickerBg || "#ffffff";
  ctx.fill();
  ctx.restore();

  const cy = y + pillH / 2;
  drawLinkGlyph(ctx, x + padX + 14, cy, cfg.linkStickerColor || "#111111");

  ctx.fillStyle = cfg.linkStickerColor || "#111111";
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.font = `700 ${fontSize}px Inter, Helvetica, Arial, sans-serif`;
  ctx.fillText(label, x + padX + iconW, cy, pillW - padX * 2 - iconW);
}

function drawLinkGlyph(ctx: CanvasRenderingContext2D, cx: number, cy: number, color: string) {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = 6;
  ctx.lineCap = "round";
  ctx.translate(cx, cy);
  ctx.rotate(-Math.PI / 4);
  // two interlocking link halves
  ctx.beginPath();
  ctx.arc(-9, 0, 12, Math.PI * 0.5, Math.PI * 1.5);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(9, 0, 12, Math.PI * 1.5, Math.PI * 0.5);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(-8, 0);
  ctx.lineTo(8, 0);
  ctx.stroke();
  ctx.restore();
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


function wrap(ctx: CanvasRenderingContext2D, text: string, maxW: number, fontSize: number) {
  ctx.font = `600 ${fontSize}px Inter, Helvetica, Arial, sans-serif`;
  const out: string[] = [];
  for (const paragraph of text.split("\n")) {
    let line = "";
    for (const word of paragraph.split(/\s+/)) {
      const test = line ? `${line} ${word}` : word;
      if (ctx.measureText(test).width > maxW && line) {
        out.push(line);
        line = word;
      } else line = test;
    }
    if (line) out.push(line);
  }
  return out.slice(0, 4);
}

function hexToRgba(hex: string, alpha: number) {
  const m = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex || "#000000");
  if (!m) return `rgba(0,0,0,${alpha})`;
  return `rgba(${parseInt(m[1], 16)},${parseInt(m[2], 16)},${parseInt(m[3], 16)},${alpha})`;
}

export async function upload(canvas: HTMLCanvasElement): Promise<string | null> {
  const blob: Blob | null = await new Promise((r) => canvas.toBlob(r, "image/jpeg", 0.92));
  if (!blob) return null;
  const path = `post-overlays/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.jpg`;
  const { error } = await supabase.storage
    .from("product-images")
    .upload(path, blob, { contentType: "image/jpeg", upsert: true });
  if (error) return null;
  return supabase.storage.from("product-images").getPublicUrl(path).data.publicUrl;
}
