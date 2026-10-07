// Browser-side video editor using ffmpeg.wasm.
// Supports trim + multi text overlays. Re-encodes to H.264 MP4.
import { FFmpeg } from "@ffmpeg/ffmpeg";
import { fetchFile, toBlobURL } from "@ffmpeg/util";

let ffmpegInstance: FFmpeg | null = null;
let loadPromise: Promise<void> | null = null;

const CORE_BASE = "https://unpkg.com/@ffmpeg/core@0.12.10/dist/umd";

async function getFFmpeg(onProgress?: (p: number) => void): Promise<FFmpeg> {
  if (!ffmpegInstance) ffmpegInstance = new FFmpeg();
  const ff = ffmpegInstance;
  if (!loadPromise) {
    loadPromise = (async () => {
      const [coreURL, wasmURL] = await Promise.all([
        toBlobURL(`${CORE_BASE}/ffmpeg-core.js`, "text/javascript"),
        toBlobURL(`${CORE_BASE}/ffmpeg-core.wasm`, "application/wasm"),
      ]);
      await ff.load({ coreURL, wasmURL });
    })();
  }
  await loadPromise;
  if (onProgress) ff.on("progress", ({ progress }) => onProgress(Math.min(99, Math.round(progress * 100))));
  return ff;
}

export interface TextOverlay {
  id: string;
  text: string;
  xPct: number;       // 0–100 (center-x)
  yPct: number;       // 0–100 (center-y)
  fontSize: number;   // px relative to video height
  color: string;      // CSS color
  bg: boolean;        // semi-transparent black background
  startSec: number;
  endSec: number;
}

export interface EditOptions {
  videoUrl: string;
  videoWidth: number;
  videoHeight: number;
  videoDurationSec: number;
  startSec: number;
  endSec: number;
  overlays: TextOverlay[];
  onProgress?: (p: number) => void;
}

/**
 * Render a transparent PNG the size of the video with the given overlays painted.
 * Returns a Uint8Array of the PNG bytes.
 */
async function renderOverlayPng(
  width: number,
  height: number,
  overlays: TextOverlay[],
): Promise<Uint8Array> {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d")!;
  ctx.clearRect(0, 0, width, height);
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  for (const o of overlays) {
    const fs = Math.max(12, o.fontSize);
    ctx.font = `700 ${fs}px Inter, system-ui, -apple-system, "Helvetica Neue", Arial, sans-serif`;
    const x = (o.xPct / 100) * width;
    const y = (o.yPct / 100) * height;
    if (o.bg) {
      const m = ctx.measureText(o.text);
      const padX = fs * 0.5;
      const padY = fs * 0.3;
      const w = m.width + padX * 2;
      const h = fs + padY * 2;
      ctx.fillStyle = "rgba(0,0,0,0.55)";
      ctx.beginPath();
      const r = Math.min(h / 2, 18);
      const rx = x - w / 2, ry = y - h / 2;
      ctx.moveTo(rx + r, ry);
      ctx.arcTo(rx + w, ry, rx + w, ry + h, r);
      ctx.arcTo(rx + w, ry + h, rx, ry + h, r);
      ctx.arcTo(rx, ry + h, rx, ry, r);
      ctx.arcTo(rx, ry, rx + w, ry, r);
      ctx.closePath();
      ctx.fill();
    } else {
      // soft drop shadow for legibility
      ctx.shadowColor = "rgba(0,0,0,0.65)";
      ctx.shadowBlur = fs * 0.25;
    }
    ctx.fillStyle = o.color;
    ctx.fillText(o.text, x, y);
    ctx.shadowBlur = 0;
  }
  const blob = await new Promise<Blob>((res) => canvas.toBlob((b) => res(b!), "image/png"));
  const buf = new Uint8Array(await blob.arrayBuffer());
  return buf;
}

export async function editVideo(opts: EditOptions): Promise<Blob> {
  const ff = await getFFmpeg(opts.onProgress);
  const ts = Date.now();
  const inV = `in_${ts}.mp4`;
  const out = `out_${ts}.mp4`;

  await ff.writeFile(inV, await fetchFile(opts.videoUrl));

  const args: string[] = ["-y", "-i", inV];
  const filterParts: string[] = [];

  // Build overlay inputs (one PNG per distinct time range).
  // For simplicity we render ONE composite PNG with all overlays and apply it
  // for the full trimmed range. Per-overlay time gating is approximated by
  // stripping overlays whose time range falls outside the trim window.
  const trimmed = opts.overlays
    .map((o) => ({
      ...o,
      startSec: Math.max(o.startSec, opts.startSec),
      endSec: Math.min(o.endSec, opts.endSec),
    }))
    .filter((o) => o.endSec > o.startSec && o.text.trim().length > 0);

  let lastLabel = "0:v";
  if (trimmed.length > 0) {
    // Group overlays that share the same time range so we can show/hide together.
    const groups = new Map<string, TextOverlay[]>();
    for (const o of trimmed) {
      const k = `${o.startSec.toFixed(2)}_${o.endSec.toFixed(2)}`;
      const arr = groups.get(k) || [];
      arr.push(o);
      groups.set(k, arr);
    }
    let idx = 0;
    for (const [, group] of groups) {
      const png = await renderOverlayPng(opts.videoWidth, opts.videoHeight, group);
      const name = `ovl_${idx}.png`;
      await ff.writeFile(name, png);
      args.push("-i", name);
      const inputIdx = idx + 1;
      const start = (group[0].startSec - opts.startSec).toFixed(2);
      const end = (group[0].endSec - opts.startSec).toFixed(2);
      const next = `v${idx + 1}`;
      filterParts.push(`[${lastLabel}][${inputIdx}:v]overlay=0:0:enable='between(t,${start},${end})'[${next}]`);
      lastLabel = next;
      idx++;
    }
  }

  // Trim using -ss / -to relative to input timeline.
  args.push(
    "-ss", opts.startSec.toFixed(2),
    "-to", opts.endSec.toFixed(2),
  );

  if (filterParts.length > 0) {
    args.push("-filter_complex", filterParts.join(";"), "-map", `[${lastLabel}]`, "-map", "0:a?");
  }

  args.push(
    "-c:v", "libx264",
    "-preset", "veryfast",
    "-crf", "23",
    "-pix_fmt", "yuv420p",
    "-c:a", "aac",
    "-b:a", "128k",
    "-movflags", "+faststart",
    out,
  );

  await ff.exec(args);

  const data = await ff.readFile(out);
  try { await ff.deleteFile(inV); } catch {}
  try { await ff.deleteFile(out); } catch {}

  const u8 = data instanceof Uint8Array ? data : new Uint8Array(data as any);
  return new Blob([u8], { type: "video/mp4" });
}

export interface StitchOptions {
  clipUrls: string[];
  width: number;
  height: number;
  /** Burn-in captions, one per clip (optional) */
  captions?: (string | undefined)[];
  onProgress?: (p: number) => void;
}

/**
 * Concatenate several generated scene clips into one master reel.
 * Every clip is normalised to the same resolution / fps / audio layout first so
 * the concat filter never fails on mismatched streams.
 */
export async function stitchVideos(opts: StitchOptions): Promise<Blob> {
  const ff = await getFFmpeg(opts.onProgress);
  const ts = Date.now();
  const names: string[] = [];

  for (let i = 0; i < opts.clipUrls.length; i++) {
    const n = `clip_${ts}_${i}.mp4`;
    await ff.writeFile(n, await fetchFile(opts.clipUrls[i]));
    names.push(n);
  }

  const out = `master_${ts}.mp4`;
  const args: string[] = ["-y"];
  names.forEach((n) => args.push("-i", n));

  const parts: string[] = [];
  const labels: string[] = [];
  names.forEach((_, i) => {
    parts.push(
      `[${i}:v]scale=${opts.width}:${opts.height}:force_original_aspect_ratio=increase,` +
        `crop=${opts.width}:${opts.height},fps=30,setsar=1[v${i}]`,
    );
    parts.push(`[${i}:a?]anull[a${i}]`);
    labels.push(`[v${i}][a${i}]`);
  });
  parts.push(`${labels.join("")}concat=n=${names.length}:v=1:a=1[vout][aout]`);

  args.push(
    "-filter_complex", parts.join(";"),
    "-map", "[vout]", "-map", "[aout]",
    "-c:v", "libx264", "-preset", "veryfast", "-crf", "23",
    "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "128k",
    "-movflags", "+faststart",
    out,
  );

  try {
    await ff.exec(args);
  } catch (e) {
    // Fallback: video-only concat (some clips arrive without an audio track).
    const vOnly = names.map((_, i) =>
      `[${i}:v]scale=${opts.width}:${opts.height}:force_original_aspect_ratio=increase,crop=${opts.width}:${opts.height},fps=30,setsar=1[v${i}]`,
    );
    vOnly.push(`${names.map((_, i) => `[v${i}]`).join("")}concat=n=${names.length}:v=1:a=0[vout]`);
    const fbArgs: string[] = ["-y"];
    names.forEach((n) => fbArgs.push("-i", n));
    fbArgs.push(
      "-filter_complex", vOnly.join(";"),
      "-map", "[vout]",
      "-c:v", "libx264", "-preset", "veryfast", "-crf", "23",
      "-pix_fmt", "yuv420p", "-movflags", "+faststart", out,
    );
    await ff.exec(fbArgs);
  }

  const data = await ff.readFile(out);
  for (const n of names) { try { await ff.deleteFile(n); } catch {} }
  try { await ff.deleteFile(out); } catch {}
  const u8 = data instanceof Uint8Array ? data : new Uint8Array(data as any);
  return new Blob([u8], { type: "video/mp4" });
}

