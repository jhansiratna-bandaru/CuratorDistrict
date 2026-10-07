// Client-side renderer for "Animated Image" Instagram ad videos.
// Renders a 10s 1080x1920 MP4 with Ken Burns zoom + navy/gold text overlays
// using <canvas> + MediaRecorder, then uploads to the public `ad-videos`
// bucket and upserts the cache row in `product_ad_videos`.
//
// No AI, no external API, no cost. Works in any modern browser.
import { supabase } from "@/integrations/supabase/client";
import { getProductPrimaryImageUrl, type InstagramRenderableProduct } from "@/lib/instagramMediaPrep";

export type AdProduct = InstagramRenderableProduct;

const W = 1080;
const H = 1920;
const FPS = 30;
const DURATION_S = 10;

// Brand palette (navy / gold / cream) — kept in sync with index.css tokens.
const NAVY_DEEP = "#0b1d4d";
const NAVY = "#1e3a8a";
const GOLD = "#f4c95d";
const CREAM = "#fdf8ec";

const loadImage = (src: string): Promise<HTMLImageElement> =>
  new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = (e) => reject(e);
    img.src = src;
  });

const easeInOut = (t: number) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);

const drawCoverImage = (
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  x: number, y: number, w: number, h: number,
  zoom: number, panX: number, panY: number,
) => {
  const ir = img.width / img.height;
  const tr = w / h;
  let sw: number, sh: number;
  if (ir > tr) { sh = img.height; sw = sh * tr; }
  else { sw = img.width; sh = sw / tr; }
  // Apply zoom by shrinking source rect
  const zsw = sw / zoom;
  const zsh = sh / zoom;
  const sx = (img.width - zsw) / 2 + panX * (sw - zsw) / 2;
  const sy = (img.height - zsh) / 2 + panY * (sh - zsh) / 2;
  ctx.drawImage(img, sx, sy, zsw, zsh, x, y, w, h);
};

const wrapText = (
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines = 2,
): string[] => {
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let current = "";
  for (const w of words) {
    const test = current ? `${current} ${w}` : w;
    if (ctx.measureText(test).width > maxWidth && current) {
      lines.push(current);
      current = w;
      if (lines.length === maxLines - 1) break;
    } else {
      current = test;
    }
  }
  if (current) lines.push(current);
  if (lines.length === maxLines && words.length > lines.join(" ").split(/\s+/).length) {
    lines[lines.length - 1] = lines[lines.length - 1].replace(/\s*\S+$/, "") + "…";
  }
  return lines;
};

const drawFrame = (
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  product: AdProduct,
  t: number, // 0..1 progress
) => {
  // Navy gradient background
  const bg = ctx.createLinearGradient(0, 0, W, H);
  bg.addColorStop(0, NAVY_DEEP);
  bg.addColorStop(1, NAVY);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  // Subtle gold radial glow behind product
  const glow = ctx.createRadialGradient(W / 2, H * 0.42, 50, W / 2, H * 0.42, 700);
  glow.addColorStop(0, "rgba(244, 201, 93, 0.35)");
  glow.addColorStop(1, "rgba(244, 201, 93, 0)");
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, W, H);

  // ===== Ken Burns product image (top 60% of canvas) =====
  const imgX = 80;
  const imgY = 220;
  const imgW = W - 160;
  const imgH = 980;

  // Rounded clip
  ctx.save();
  const r = 48;
  ctx.beginPath();
  ctx.moveTo(imgX + r, imgY);
  ctx.arcTo(imgX + imgW, imgY, imgX + imgW, imgY + imgH, r);
  ctx.arcTo(imgX + imgW, imgY + imgH, imgX, imgY + imgH, r);
  ctx.arcTo(imgX, imgY + imgH, imgX, imgY, r);
  ctx.arcTo(imgX, imgY, imgX + imgW, imgY, r);
  ctx.closePath();
  ctx.clip();

  // White card behind image
  ctx.fillStyle = CREAM;
  ctx.fillRect(imgX, imgY, imgW, imgH);

  // Ken Burns: zoom 1.0 -> 1.18 with slow drift
  const zoom = 1.0 + 0.18 * easeInOut(t);
  const panX = Math.sin(t * Math.PI) * 0.3;
  const panY = -0.2 + t * 0.4;
  drawCoverImage(ctx, img, imgX + 30, imgY + 30, imgW - 60, imgH - 60, zoom, panX, panY);
  ctx.restore();

  // Gold border on card
  ctx.strokeStyle = GOLD;
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.roundRect(imgX, imgY, imgW, imgH, r);
  ctx.stroke();

  // ===== Top brand bar =====
  ctx.fillStyle = GOLD;
  ctx.font = "700 44px system-ui, -apple-system, Segoe UI, Roboto, sans-serif";
  ctx.textAlign = "center";
  ctx.fillText("CURATOR DISTRICT", W / 2, 110);
  ctx.fillStyle = CREAM;
  ctx.font = "500 28px system-ui, -apple-system, Segoe UI, Roboto, sans-serif";
  ctx.fillText("PREMIUM DEALS", W / 2, 152);

  // ===== Animated badge (top-right, slides + bounces in 0..1.5s) =====
  const listing = product.platform_listings?.[0];
  const price = Number(listing?.price || 0);
  const orig = Number(listing?.original_price || 0);
  const discount = orig > price && orig > 0 ? Math.round(((orig - price) / orig) * 100) : 0;
  if (discount > 0) {
    const badgeT = Math.min(1, t / 0.15); // appears in first 15% of video
    const slideX = (1 - easeInOut(badgeT)) * 300;
    ctx.save();
    ctx.translate(W - 80 - slideX, 280);
    ctx.rotate(-0.18);
    ctx.fillStyle = GOLD;
    ctx.beginPath();
    ctx.roundRect(-130, -60, 260, 120, 16);
    ctx.fill();
    ctx.fillStyle = NAVY_DEEP;
    ctx.font = "900 64px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(`-${discount}%`, 0, 0);
    ctx.restore();
    ctx.textBaseline = "alphabetic";
  }

  // ===== Bottom info panel =====
  const panelY = 1280;
  const panelH = 560;

  // Title (slides up in 1.5..3s)
  const titleT = Math.max(0, Math.min(1, (t - 0.15) / 0.15));
  const titleOffset = (1 - easeInOut(titleT)) * 60;
  const titleAlpha = easeInOut(titleT);
  ctx.save();
  ctx.globalAlpha = titleAlpha;
  ctx.fillStyle = CREAM;
  ctx.font = "800 60px system-ui, sans-serif";
  ctx.textAlign = "center";
  const titleLines = wrapText(ctx, product.title || "Amazing Deal", W - 160, 2);
  titleLines.forEach((line, i) => {
    ctx.fillText(line, W / 2, panelY + 70 + i * 72 + titleOffset);
  });
  ctx.restore();

  // Price block (fades in 3..4.5s)
  const priceT = Math.max(0, Math.min(1, (t - 0.3) / 0.15));
  if (priceT > 0) {
    ctx.save();
    ctx.globalAlpha = easeInOut(priceT);
    const priceY = panelY + 70 + titleLines.length * 72 + 60;

    // "NOW" label
    ctx.fillStyle = GOLD;
    ctx.font = "700 28px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("NOW ONLY", W / 2, priceY);

    // Price big
    ctx.fillStyle = CREAM;
    ctx.font = "900 130px system-ui, sans-serif";
    ctx.fillText(`$${price.toFixed(2)}`, W / 2, priceY + 130);

    // Original price strikethrough
    if (orig > price && orig > 0) {
      ctx.font = "600 44px system-ui, sans-serif";
      ctx.fillStyle = "rgba(253, 248, 236, 0.55)";
      const strikeText = `was $${orig.toFixed(2)}`;
      ctx.fillText(strikeText, W / 2, priceY + 190);
      const sw = ctx.measureText(strikeText).width;
      ctx.strokeStyle = GOLD;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(W / 2 - sw / 2 - 10, priceY + 175);
      ctx.lineTo(W / 2 + sw / 2 + 10, priceY + 175);
      ctx.stroke();
    }
    ctx.restore();
  }

  // CTA button (pulses in last 3s)
  const ctaT = Math.max(0, Math.min(1, (t - 0.55) / 0.15));
  if (ctaT > 0) {
    const pulse = 1 + Math.sin(t * Math.PI * 6) * 0.04;
    ctx.save();
    ctx.globalAlpha = easeInOut(ctaT);
    ctx.translate(W / 2, H - 140);
    ctx.scale(pulse, pulse);
    ctx.fillStyle = GOLD;
    ctx.beginPath();
    ctx.roundRect(-300, -55, 600, 110, 55);
    ctx.fill();
    ctx.fillStyle = NAVY_DEEP;
    ctx.font = "900 48px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("SHOP NOW →", 0, 0);
    ctx.restore();
    ctx.textBaseline = "alphabetic";
  }
};

/* ---------------------------------------------------------------------------
 * Encoding
 * ---------------------------------------------------------------------------
 * Instagram (and Zernio's video pipeline) require a real H.264 MP4. Browser
 * MediaRecorder almost always produces WebM (VP8/VP9), which Zernio rejects
 * silently — so the post fell back to the static product image.
 *
 * Path A (preferred): WebCodecs `VideoEncoder` (avc) + `mp4-muxer` to write a
 *   real H.264 MP4 in-browser. Available in Chrome / Edge / Opera.
 * Path B (fallback): MediaRecorder with whatever the browser supports
 *   (mp4 if Safari supports it, otherwise webm so the user at least gets
 *    something to inspect locally — won't post to IG).
 * ------------------------------------------------------------------------- */

const supportsWebCodecsMp4 = (): boolean => {
  // @ts-ignore
  return typeof window !== "undefined" && typeof (window as any).VideoEncoder !== "undefined";
};

async function encodeMp4WithWebCodecs(
  product: AdProduct,
  img: HTMLImageElement,
  ctx: CanvasRenderingContext2D,
): Promise<Blob> {
  // Dynamically import muxer so non-supporting browsers don't pay the cost.
  // @ts-ignore - no bundled types
  const { Muxer, ArrayBufferTarget } = await import("mp4-muxer");

  const target = new ArrayBufferTarget();
  const muxer = new Muxer({
    target,
    video: { codec: "avc", width: W, height: H, frameRate: FPS },
    fastStart: "in-memory",
    firstTimestampBehavior: "offset",
  });

  // @ts-ignore
  const encoder = new (window as any).VideoEncoder({
    output: (chunk: any, meta: any) => muxer.addVideoChunk(chunk, meta),
    error: (e: any) => console.error("VideoEncoder error:", e),
  });

  encoder.configure({
    codec: "avc1.42E028", // H.264 Baseline 4.0 — broad compatibility (IG-friendly)
    width: W,
    height: H,
    bitrate: 8_000_000,
    framerate: FPS,
    avc: { format: "avc" },
  });

  const totalFrames = FPS * DURATION_S;
  const frameDurUs = Math.round(1_000_000 / FPS);
  // @ts-ignore
  const VFCtor = (window as any).VideoFrame;

  for (let f = 0; f < totalFrames; f++) {
    const t = f / (totalFrames - 1);
    drawFrame(ctx, img, product, t);
    const frame = new VFCtor(ctx.canvas, {
      timestamp: f * frameDurUs,
      duration: frameDurUs,
    });
    // Force a keyframe every 2s for safer playback / posting.
    encoder.encode(frame, { keyFrame: f % (FPS * 2) === 0 });
    frame.close();
    if (f % 5 === 0) await new Promise((r) => setTimeout(r, 0)); // yield
  }
  await encoder.flush();
  encoder.close();
  muxer.finalize();

  return new Blob([target.buffer], { type: "video/mp4" });
}

const pickRecorderMime = (): string => {
  const candidates = [
    "video/mp4;codecs=h264",
    "video/mp4",
    "video/webm;codecs=vp9",
    "video/webm;codecs=vp8",
    "video/webm",
  ];
  for (const m of candidates) {
    // @ts-ignore
    if (typeof MediaRecorder !== "undefined" && MediaRecorder.isTypeSupported?.(m)) return m;
  }
  return "video/webm";
};

async function encodeWithMediaRecorder(
  product: AdProduct,
  img: HTMLImageElement,
  ctx: CanvasRenderingContext2D,
  canvas: HTMLCanvasElement,
): Promise<Blob> {
  // @ts-ignore
  const stream = canvas.captureStream(FPS) as MediaStream;
  const mime = pickRecorderMime();
  // @ts-ignore
  const recorder = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 8_000_000 });
  const chunks: BlobPart[] = [];
  recorder.ondataavailable = (e: BlobEvent) => { if (e.data.size) chunks.push(e.data); };
  const stopped = new Promise<void>((resolve) => { recorder.onstop = () => resolve(); });
  recorder.start();

  const totalFrames = FPS * DURATION_S;
  const startMs = performance.now();
  for (let f = 0; f < totalFrames; f++) {
    const t = f / (totalFrames - 1);
    drawFrame(ctx, img, product, t);
    const targetMs = startMs + (f * 1000) / FPS;
    const now = performance.now();
    const wait = Math.max(8, targetMs + 1000 / FPS - now);
    await new Promise((r) => setTimeout(r, wait));
  }
  recorder.stop();
  await stopped;
  return new Blob(chunks, { type: mime });
}

export async function renderAnimatedAdVideo(product: AdProduct): Promise<Blob> {
  const imgUrl = getProductPrimaryImageUrl(product);
  if (!imgUrl) throw new Error("Product has no image to animate.");
  const img = await loadImage(imgUrl);

  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas 2D not available.");

  // roundRect polyfill
  if (!(ctx as any).roundRect) {
    (ctx as any).roundRect = function (x: number, y: number, w: number, h: number, r: number) {
      this.beginPath();
      this.moveTo(x + r, y);
      this.arcTo(x + w, y, x + w, y + h, r);
      this.arcTo(x + w, y + h, x, y + h, r);
      this.arcTo(x, y + h, x, y, r);
      this.arcTo(x, y, x + w, y, r);
      this.closePath();
      return this;
    };
  }

  if (supportsWebCodecsMp4()) {
    try {
      return await encodeMp4WithWebCodecs(product, img, ctx);
    } catch (e) {
      console.warn("[animatedAdRenderer] WebCodecs MP4 failed, falling back to MediaRecorder:", e);
    }
  }
  return await encodeWithMediaRecorder(product, img, ctx, canvas);
}

export async function generateAnimatedAdAndUpload(product: AdProduct): Promise<{ url: string }> {
  const blob = await renderAnimatedAdVideo(product);
  const isMp4 = blob.type.includes("mp4");
  const ext = isMp4 ? "mp4" : "webm";
  const fileName = `${product.id}-anim-${Date.now()}.${ext}`;
  const { error: upErr } = await supabase.storage
    .from("ad-videos")
    .upload(fileName, blob, { contentType: blob.type, upsert: true });
  if (upErr) throw new Error(`Upload failed: ${upErr.message}`);
  const { data: pub } = supabase.storage.from("ad-videos").getPublicUrl(fileName);
  const publicUrl = pub.publicUrl;

  await supabase.from("product_ad_videos").upsert({
    product_id: product.id,
    video_url: publicUrl,
    status: "ready",
    model: isMp4 ? "client-canvas-kenburns-mp4" : "client-canvas-kenburns-webm",
    prompt: "Ken Burns zoom with navy and gold text overlays",
    duration_seconds: DURATION_S,
    aspect_ratio: "9:16",
  }, { onConflict: "product_id" });

  if (!isMp4) {
    console.warn("[animatedAdRenderer] Browser produced WebM, not MP4. Instagram will reject this video. Use Chrome / Edge for MP4 output.");
  }

  return { url: publicUrl };
}

