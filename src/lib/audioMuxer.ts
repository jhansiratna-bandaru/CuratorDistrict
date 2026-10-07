// Browser-side audio muxing using ffmpeg.wasm.
// Loads core lazily, so it only impacts users who actually tag music.
import { FFmpeg } from "@ffmpeg/ffmpeg";
import { fetchFile, toBlobURL } from "@ffmpeg/util";

let ffmpegInstance: FFmpeg | null = null;
let loadPromise: Promise<void> | null = null;

const CORE_BASE = "https://unpkg.com/@ffmpeg/core@0.12.10/dist/esm";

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

export interface MuxResult {
  blob: Blob;
}

/**
 * Mux a remote audio track over a remote video. Uses the video's duration as the
 * cap (audio is trimmed/extended via -shortest and stream copy on video).
 */
export async function muxAudioOverVideo(
  videoUrl: string,
  audioUrl: string,
  opts: { onProgress?: (p: number) => void } = {},
): Promise<MuxResult> {
  const ff = await getFFmpeg(opts.onProgress);
  // Names must avoid collisions across runs
  const ts = Date.now();
  const inV = `in_${ts}.mp4`;
  const inA = `in_${ts}.audio`;
  const out = `out_${ts}.mp4`;

  await ff.writeFile(inV, await fetchFile(videoUrl));
  await ff.writeFile(inA, await fetchFile(audioUrl));

  // Replace any audio in the video; loop the music if it's shorter than the clip.
  await ff.exec([
    "-i", inV,
    "-stream_loop", "-1", "-i", inA,
    "-map", "0:v:0",
    "-map", "1:a:0",
    "-c:v", "copy",
    "-c:a", "aac",
    "-b:a", "128k",
    "-shortest",
    "-movflags", "+faststart",
    out,
  ]);

  const data = await ff.readFile(out);
  // Cleanup
  try { await ff.deleteFile(inV); } catch {}
  try { await ff.deleteFile(inA); } catch {}
  try { await ff.deleteFile(out); } catch {}

  const u8 = data instanceof Uint8Array ? data : new Uint8Array(data as any);
  return { blob: new Blob([u8], { type: "video/mp4" }) };
}

/**
 * Turn a still poster into a short MP4 with a music track, so it can be
 * published as an Instagram Story with sound.
 */
export async function renderImageWithMusic(
  imageUrl: string,
  audioUrl: string,
  opts: { seconds?: number; onProgress?: (p: number) => void } = {},
): Promise<MuxResult> {
  let ff: FFmpeg;
  try {
    ff = await withTimeout(getFFmpeg(opts.onProgress), 60_000, "Video engine took too long to load");
  } catch (e) {
    throw new Error(`Could not start the video engine: ${(e as Error).message}`);
  }
  const seconds = Math.min(60, Math.max(3, opts.seconds ?? 15));
  const ts = Date.now();
  const inI = `img_${ts}.png`;
  const inA = `aud_${ts}.${audioExt(audioUrl)}`;
  const out = `story_${ts}.mp4`;

  try {
    await ff.writeFile(inI, await fetchFile(imageUrl));
  } catch (e) {
    throw new Error(`Could not load the poster image: ${(e as Error).message}`);
  }
  try {
    await ff.writeFile(inA, await fetchFile(audioUrl));
  } catch (e) {
    throw new Error(`Could not load the music track: ${(e as Error).message}`);
  }

  // Decode the still once per second (framerate 1) and duplicate frames on output;
  // decoding a large PNG 25x per second in wasm is what made this crawl.
  const rc = await withTimeout(
    ff.exec([
      "-loop", "1", "-framerate", "1", "-i", inI,
      "-stream_loop", "-1", "-i", inA,
      "-map", "0:v:0",
      "-map", "1:a:0",
      "-t", String(seconds),
      "-vf", "scale=1080:1920:force_original_aspect_ratio=decrease,pad=1080:1920:(ow-iw)/2:(oh-ih)/2:color=black,format=yuv420p",
      "-r", "25",
      "-c:v", "libx264",
      "-preset", "ultrafast",
      "-tune", "stillimage",
      "-pix_fmt", "yuv420p",
      "-c:a", "aac",
      "-b:a", "128k",
      "-ac", "2",
      "-shortest",
      "-movflags", "+faststart",
      out,
    ]),
    240_000,
    "Rendering the story took too long",
  );

  let data: Uint8Array | string | null = null;
  try {
    data = await ff.readFile(out);
  } catch {
    data = null;
  }
  try { await ff.deleteFile(inI); } catch {}
  try { await ff.deleteFile(inA); } catch {}
  try { await ff.deleteFile(out); } catch {}

  if (rc !== 0 || !data || (data as Uint8Array).length === 0) {
    throw new Error("The music track could not be mixed onto the poster (unsupported audio file?). Try an MP3.");
  }

  const u8 = data instanceof Uint8Array ? data : new Uint8Array(data as any);
  return { blob: new Blob([u8], { type: "video/mp4" }) };
}

function audioExt(url: string): string {
  const m = url.split("?")[0].match(/\.([a-z0-9]{2,5})$/i);
  const ext = (m?.[1] || "").toLowerCase();
  return ["mp3", "m4a", "aac", "wav", "ogg", "oga", "flac", "mp4", "m4v", "webm", "opus"].includes(ext) ? ext : "mp3";
}

function withTimeout<T>(p: Promise<T>, ms: number, label: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const t = setTimeout(() => reject(new Error(label)), ms);
    p.then((v) => { clearTimeout(t); resolve(v); }, (e) => { clearTimeout(t); reject(e); });
  });
}
