import { supabase } from "@/integrations/supabase/client";

export type InstagramRenderableProduct = {
  id: string;
  title: string;
  image_url?: string | null;
  image_urls?: string[] | null;
  short_description?: string | null;
  platform_listings?: Array<{ price?: number; original_price?: number | null }>;
};

const W = 1080;
const H = 1920;

const NAVY_DEEP = "#0b1d4d";
const NAVY = "#1e3a8a";
const GOLD = "#f4c95d";
const CREAM = "#fdf8ec";

export const getProductPrimaryImageUrl = (product: InstagramRenderableProduct) =>
  product.image_url || product.image_urls?.[0] || "";

const loadImage = (src: string): Promise<HTMLImageElement> =>
  new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = (e) => reject(e);
    img.src = src;
  });

const drawCoverImage = (
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  x: number,
  y: number,
  w: number,
  h: number,
) => {
  const ir = img.width / img.height;
  const tr = w / h;
  let dw = w;
  let dh = h;
  let dx = x;
  let dy = y;

  if (ir > tr) {
    dh = h;
    dw = h * ir;
    dx = x - (dw - w) / 2;
  } else {
    dw = w;
    dh = w / ir;
    dy = y - (dh - h) / 2;
  }

  ctx.drawImage(img, dx, dy, dw, dh);
};

const drawContainImage = (
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  x: number,
  y: number,
  w: number,
  h: number,
) => {
  const scale = Math.min(w / img.width, h / img.height);
  const dw = img.width * scale;
  const dh = img.height * scale;
  const dx = x + (w - dw) / 2;
  const dy = y + (h - dh) / 2;
  ctx.drawImage(img, dx, dy, dw, dh);
};

const drawRoundedRect = (
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) => {
  if (typeof (ctx as any).roundRect === "function") {
    ctx.roundRect(x, y, w, h, r);
    return;
  }
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
};

export async function prepareInstagramSourceAsset(
  product: InstagramRenderableProduct,
): Promise<{ url: string }> {
  const imgUrl = getProductPrimaryImageUrl(product);
  if (!imgUrl) throw new Error("Product has no image to prepare.");

  const img = await loadImage(imgUrl);
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas 2D not available.");

  const bg = ctx.createLinearGradient(0, 0, W, H);
  bg.addColorStop(0, NAVY_DEEP);
  bg.addColorStop(1, NAVY);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  ctx.save();
  ctx.filter = "blur(48px) saturate(1.15)";
  ctx.globalAlpha = 0.7;
  drawCoverImage(ctx, img, -80, -80, W + 160, H + 160);
  ctx.restore();

  ctx.fillStyle = "rgba(11, 29, 77, 0.45)";
  ctx.fillRect(0, 0, W, H);

  const glow = ctx.createRadialGradient(W / 2, H * 0.42, 80, W / 2, H * 0.42, 720);
  glow.addColorStop(0, "rgba(244, 201, 93, 0.32)");
  glow.addColorStop(1, "rgba(244, 201, 93, 0)");
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, W, H);

  const cardX = 86;
  const cardY = 180;
  const cardW = W - 172;
  const cardH = 1260;
  const radius = 54;

  ctx.save();
  ctx.beginPath();
  drawRoundedRect(ctx, cardX, cardY, cardW, cardH, radius);
  ctx.closePath();
  ctx.shadowColor = "rgba(0, 0, 0, 0.28)";
  ctx.shadowBlur = 50;
  ctx.fillStyle = CREAM;
  ctx.fill();
  ctx.restore();

  ctx.save();
  ctx.beginPath();
  drawRoundedRect(ctx, cardX, cardY, cardW, cardH, radius);
  ctx.closePath();
  ctx.clip();
  drawContainImage(ctx, img, cardX + 56, cardY + 56, cardW - 112, cardH - 112);
  ctx.restore();

  ctx.strokeStyle = GOLD;
  ctx.lineWidth = 6;
  ctx.beginPath();
  drawRoundedRect(ctx, cardX, cardY, cardW, cardH, radius);
  ctx.stroke();

  ctx.fillStyle = GOLD;
  ctx.font = "700 42px system-ui, -apple-system, Segoe UI, Roboto, sans-serif";
  ctx.textAlign = "center";
  ctx.fillText("CURATOR DISTRICT", W / 2, 104);

  ctx.fillStyle = "rgba(253, 248, 236, 0.92)";
  ctx.font = "500 28px system-ui, -apple-system, Segoe UI, Roboto, sans-serif";
  ctx.fillText("Instagram-safe portrait source", W / 2, H - 96);

  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (value) => {
        if (value) resolve(value);
        else reject(new Error("Failed to export portrait image."));
      },
      "image/jpeg",
      0.92,
    );
  });

  const fileName = `${product.id}-ig-source-${Date.now()}.jpg`;
  const { error: uploadError } = await supabase.storage
    .from("ad-videos")
    .upload(fileName, blob, { contentType: "image/jpeg", upsert: true });

  if (uploadError) throw new Error(`Portrait source upload failed: ${uploadError.message}`);

  const { data: pub } = supabase.storage.from("ad-videos").getPublicUrl(fileName);
  return { url: pub.publicUrl };
}