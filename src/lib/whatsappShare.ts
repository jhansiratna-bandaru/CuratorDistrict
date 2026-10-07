import { supabase } from "@/integrations/supabase/client";
import type { WhatsAppConfig } from "@/lib/whatsappConfig";

const W = 1200;
const H = 630;

const loadImage = (src: string) =>
  new Promise<HTMLImageElement>((resolve, reject) => {
    const i = new Image();
    i.crossOrigin = "anonymous";
    i.onload = () => resolve(i);
    i.onerror = () => reject(new Error("image load failed"));
    i.src = src;
  });

const fill = (t: string, vars: { title: string; link: string }) =>
  (t || "").replace(/\{title\}/g, vars.title).replace(/\{link\}/g, vars.link).trim();

/**
 * Renders the WhatsApp share image from the configured template:
 * background (AI generated / uploaded) + product shot + headline + subline.
 */
export async function renderWhatsAppTemplateImage(
  cfg: WhatsAppConfig,
  vars: { title: string; link: string; imageUrl?: string | null },
): Promise<string | null> {
  try {
    const canvas = document.createElement("canvas");
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;

    // Background
    if (cfg.templateBgUrl) {
      try {
        const bg = await loadImage(cfg.templateBgUrl);
        const s = Math.max(W / bg.width, H / bg.height);
        ctx.drawImage(bg, (W - bg.width * s) / 2, (H - bg.height * s) / 2, bg.width * s, bg.height * s);
      } catch {
        paintGradient(ctx);
      }
    } else {
      paintGradient(ctx);
    }

    // Product card on the left
    if (vars.imageUrl) {
      try {
        const img = await loadImage(vars.imageUrl);
        const boxX = 56;
        const boxY = 95;
        const box = 440;
        ctx.save();
        ctx.shadowColor = "rgba(0,0,0,0.35)";
        ctx.shadowBlur = 40;
        roundRect(ctx, boxX, boxY, box, box, 28);
        ctx.fillStyle = "#fdf8ec";
        ctx.fill();
        ctx.restore();
        const s = Math.min((box - 40) / img.width, (box - 40) / img.height);
        ctx.drawImage(
          img,
          boxX + (box - img.width * s) / 2,
          boxY + (box - img.height * s) / 2,
          img.width * s,
          img.height * s,
        );
      } catch { /* ignore */ }
    }

    // Copy on the right
    const textX = 560;
    const headline = fill(cfg.headline, vars);
    const subline = fill(cfg.subline, vars);

    ctx.fillStyle = cfg.accentColor || "#f4c95d";
    ctx.fillRect(textX, 110, 90, 6);

    ctx.fillStyle = cfg.textColor || "#ffffff";
    ctx.textAlign = "left";
    ctx.textBaseline = "top";
    const lines = wrap(ctx, headline, W - textX - 60, 52, "700");
    lines.forEach((l, i) => {
      ctx.font = `700 52px Inter, Helvetica, Arial, sans-serif`;
      ctx.fillText(l, textX, 160 + i * 64);
    });

    if (subline) {
      ctx.fillStyle = cfg.accentColor || "#f4c95d";
      ctx.font = `500 30px Inter, Helvetica, Arial, sans-serif`;
      const sl = wrap(ctx, subline, W - textX - 60, 30, "500");
      sl.slice(0, 2).forEach((l, i) => ctx.fillText(l, textX, 180 + lines.length * 64 + i * 40));
    }

    ctx.fillStyle = cfg.textColor || "#ffffff";
    ctx.font = `600 26px Inter, Helvetica, Arial, sans-serif`;
    ctx.fillText("curatordistrict.com", textX, H - 90);

    const blob: Blob | null = await new Promise((r) => canvas.toBlob(r, "image/jpeg", 0.92));
    if (!blob) return null;
    const path = `whatsapp-cards/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.jpg`;
    const { error } = await supabase.storage
      .from("product-images")
      .upload(path, blob, { contentType: "image/jpeg", upsert: true });
    if (error) return null;
    return supabase.storage.from("product-images").getPublicUrl(path).data.publicUrl;
  } catch {
    return null;
  }
}

function paintGradient(ctx: CanvasRenderingContext2D) {
  const g = ctx.createLinearGradient(0, 0, W, H);
  g.addColorStop(0, "#0b1d4d");
  g.addColorStop(1, "#132a6b");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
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

function wrap(ctx: CanvasRenderingContext2D, text: string, maxW: number, size: number, weight: string) {
  ctx.font = `${weight} ${size}px Inter, Helvetica, Arial, sans-serif`;
  const out: string[] = [];
  let line = "";
  for (const word of (text || "").split(/\s+/)) {
    const test = line ? `${line} ${word}` : word;
    if (ctx.measureText(test).width > maxW && line) {
      out.push(line);
      line = word;
    } else line = test;
  }
  if (line) out.push(line);
  return out.slice(0, 3);
}
