// Lightweight in-memory background job tracker for Zernio pushes &
// Instagram video generations. Survives tab navigation within the SPA
// (module-level state) but resets on full reload — that's fine because
// the underlying data (product_ad_videos, product_pushes) is durable.
//
// Jobs:
//  - "video"  : preparing/animating/AI-rendering an Instagram video
//  - "push"   : posting a product to one or more Zernio platforms
//
// Subscribers (UI) get notified via a simple pub/sub.

import { supabase } from "@/integrations/supabase/client";


export type JobKind = "video" | "push";
export type JobStatus = "queued" | "running" | "succeeded" | "failed";

export interface Job {
  id: string;
  kind: JobKind;
  product_id: string;
  product_title: string;
  product_image?: string | null;
  status: JobStatus;
  message: string;
  progress: number; // 0-100
  started_at: number;
  ended_at?: number;
  meta?: Record<string, any>;
}

const jobs: Map<string, Job> = new Map();
const listeners = new Set<() => void>();
let jobsSnapshot: Job[] = [];

function recomputeSnapshot() {
  jobsSnapshot = Array.from(jobs.values()).sort((a, b) => b.started_at - a.started_at);
}

function emit() {
  recomputeSnapshot();
  listeners.forEach((l) => {
    try { l(); } catch {}
  });
}

export function subscribeJobs(fn: () => void): () => void {
  listeners.add(fn);
  return () => { listeners.delete(fn); };
}

export function getJobs(): Job[] {
  // Must return a stable reference between mutations for useSyncExternalStore.
  return jobsSnapshot;
}

export function activeJobCount(): number {
  let n = 0;
  jobs.forEach((j) => {
    if (j.status === "queued" || j.status === "running") n++;
  });
  return n;
}

function upsert(j: Job) {
  jobs.set(j.id, { ...j });
  emit();
}

function update(id: string, patch: Partial<Job>) {
  const cur = jobs.get(id);
  if (!cur) return;
  jobs.set(id, { ...cur, ...patch });
  emit();
}

// ---- Cancellation -------------------------------------------------------
const cancelled = new Set<string>();

export function cancelJob(id: string) {
  const j = jobs.get(id);
  if (!j) return;
  if (j.status === "succeeded" || j.status === "failed") return;
  cancelled.add(id);
  update(id, {
    status: "failed",
    progress: 100,
    message: "Cancelled by admin.",
    ended_at: Date.now(),
  });
}

export function isCancelled(id: string): boolean {
  return cancelled.has(id);
}

// ---- Web Notifications --------------------------------------------------
let notifAsked = false;
export async function ensureNotifPermission(): Promise<boolean> {
  if (typeof window === "undefined" || !("Notification" in window)) return false;
  if (Notification.permission === "granted") return true;
  if (Notification.permission === "denied") return false;
  if (notifAsked) return false;
  notifAsked = true;
  try {
    const res = await Notification.requestPermission();
    return res === "granted";
  } catch {
    return false;
  }
}

function notify(title: string, body: string, icon?: string) {
  try {
    if (typeof window === "undefined" || !("Notification" in window)) return;
    if (Notification.permission !== "granted") return;
    new Notification(title, { body, icon, tag: "zernio-job" });
  } catch {}
}

// ---- Helpers ------------------------------------------------------------
const BILLING_RE = /balance|billing|exhaust|insufficient|credit|quota|payment|charge|wallet|fund|top[\s-]?up|out of|run out|limit reached|429|402/i;
function safeMsg(msg: any, fallback = "Rendering service error. Please try again later.") {
  const s = typeof msg === "string" ? msg : (msg?.message || "");
  if (!s) return fallback;
  if (BILLING_RE.test(s)) return "Rendering service is temporarily unavailable. Please try again later.";
  return s;
}

function newId() {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

// ---- Video preparation (background) -------------------------------------
/**
 * Ensures a 9:16 MP4 exists for `product`. Tracked as a "video" job so the
 * History tab shows live progress. Returns true if a usable MP4 is ready.
 */
export async function ensureIgVideoBackground(
  product: any,
  igStyle: "static" | "animated_image" | "ai_video",
): Promise<boolean> {
  if (igStyle === "static") return true;

  // Quick cache check first — no job needed if already ready.
  const { data: cached } = await supabase
    .from("product_ad_videos")
    .select("video_url, status, aspect_ratio")
    .eq("product_id", product.id)
    .maybeSingle();
  if (
    cached?.status === "ready" &&
    cached.video_url &&
    /\.mp4($|\?)/i.test(cached.video_url) &&
    cached.aspect_ratio === "9:16"
  ) {
    return true;
  }

  const jobId = newId();
  upsert({
    id: jobId,
    kind: "video",
    product_id: product.id,
    product_title: product.title || "Untitled",
    product_image: product.image_url,
    status: "running",
     message: igStyle === "animated_image" ? "Rendering animated video…" : "Submitting video job…",
    progress: 5,
    started_at: Date.now(),
    meta: { style: igStyle },
  });

  try {
    if (igStyle === "animated_image") {
      update(jobId, { progress: 20, message: "Compositing frames in browser…" });
      const { generateAnimatedAdAndUpload } = await import("@/lib/animatedAdRenderer");
      const { url } = await generateAnimatedAdAndUpload(product);
      if (!/\.mp4($|\?)/i.test(url)) {
        update(jobId, {
          status: "failed",
          progress: 100,
          message: "Browser produced WebM (need MP4). Use Chrome/Edge.",
          ended_at: Date.now(),
        });
        notify("Video render failed", product.title || "");
        return false;
      }
      update(jobId, { status: "succeeded", progress: 100, message: "Video ready.", ended_at: Date.now() });
      notify("✅ Video ready", product.title || "");
      return true;
    }

    // ai_video → use the same in-browser animated renderer (no external AI cost)
    update(jobId, { progress: 20, message: "Compositing frames in browser…" });
    const { generateAnimatedAdAndUpload } = await import("@/lib/animatedAdRenderer");
    const { url } = await generateAnimatedAdAndUpload(product);
    if (!/\.mp4($|\?)/i.test(url)) {
      update(jobId, {
        status: "failed",
        progress: 100,
        message: "Browser produced WebM (need MP4). Use Chrome/Edge.",
        ended_at: Date.now(),
      });
      notify("Video render failed", product.title || "");
      return false;
    }
    update(jobId, { status: "succeeded", progress: 100, message: "Video ready.", ended_at: Date.now() });
    notify("✅ Video ready", product.title || "");
    return true;
  } catch (e: any) {
    update(jobId, { status: "failed", progress: 100, message: safeMsg(e), ended_at: Date.now() });
    notify("Video error", product.title || "");
    return false;
  }
}

// ---- Background push -----------------------------------------------------
export type IgFormat = "reel" | "story" | "carousel" | "static";

export interface PushOptions {
  product: any;
  platforms: string[];
  igStyle: "static" | "animated_image" | "ai_video";
  igFormat?: IgFormat;
  customCaption?: string;
}

/**
 * Ensures a 5-slide carousel is generated and cached for the product.
 * Returns true if slides exist (or were just rendered).
 */
export async function ensureIgCarouselBackground(product: any): Promise<boolean> {
  // Quick cache check
  const { data: existing } = await supabase
    .from("admin_settings")
    .select("value")
    .eq("key", `ig_carousel_${product.id}`)
    .maybeSingle();
  if (existing?.value) {
    try {
      const slides = JSON.parse(existing.value);
      if (Array.isArray(slides) && slides.length >= 2) return true;
    } catch {}
  }

  const jobId = newId();
  upsert({
    id: jobId,
    kind: "video",
    product_id: product.id,
    product_title: product.title || "Untitled",
    product_image: product.image_url,
    status: "running",
    message: "Rendering carousel slides…",
    progress: 30,
    started_at: Date.now(),
    meta: { kind: "carousel" },
  });

  try {
    const { data } = await supabase.functions.invoke("generate-ig-carousel", {
      body: { action: "generate", product_id: product.id },
    });
    if (data?.success && Array.isArray(data.slides) && data.slides.length >= 2) {
      update(jobId, { status: "succeeded", progress: 100, message: "Carousel ready.", ended_at: Date.now() });
      notify("✅ Carousel ready", product.title || "");
      return true;
    }
    update(jobId, { status: "failed", progress: 100, message: data?.message || "Carousel failed.", ended_at: Date.now() });
    return false;
  } catch (e: any) {
    update(jobId, { status: "failed", progress: 100, message: safeMsg(e), ended_at: Date.now() });
    return false;
  }
}

/** Fire-and-forget push. Tracked in History; admin gets web notification. */
export function pushProductBackground(opts: PushOptions): string {
  const { product, platforms, igStyle, igFormat = "static", customCaption } = opts;
  const jobId = newId();
  upsert({
    id: jobId,
    kind: "push",
    product_id: product.id,
    product_title: product.title || "Untitled",
    product_image: product.image_url,
    status: "queued",
    message: `Queued for ${platforms.join(", ")}`,
    progress: 0,
    started_at: Date.now(),
    meta: { platforms, igFormat },
  });

  (async () => {
    try {
      update(jobId, { status: "running", progress: 5, message: "Preparing media…" });

      const needsVideo = (igFormat === "reel" || igFormat === "story") &&
        (platforms.includes("instagram") || platforms.includes("facebook") || platforms.includes("tiktok"));
      const needsCarousel = igFormat === "carousel" &&
        (platforms.includes("instagram") || platforms.includes("facebook"));

      if (needsVideo) {
        update(jobId, { progress: 10, message: "Ensuring video…" });
        const ok = await ensureIgVideoBackground(product, "ai_video");
        if (!ok) {
          update(jobId, { status: "failed", progress: 100, message: "Could not prepare video.", ended_at: Date.now() });
          notify("Push failed", product.title || "");
          return;
        }
      } else if (needsCarousel) {
        update(jobId, { progress: 15, message: "Ensuring carousel slides…" });
        const ok = await ensureIgCarouselBackground(product);
        if (!ok) {
          update(jobId, { status: "failed", progress: 100, message: "Could not render carousel.", ended_at: Date.now() });
          notify("Push failed", product.title || "");
          return;
        }
      } else if (platforms.includes("instagram") && igStyle !== "static") {
        update(jobId, { progress: 10, message: "Ensuring Instagram video…" });
        const ok = await ensureIgVideoBackground(product, igStyle);
        if (!ok) {
          update(jobId, { status: "failed", progress: 100, message: "Could not prepare Instagram video.", ended_at: Date.now() });
          notify("Push failed", product.title || "");
          return;
        }
      }

      update(jobId, { progress: 70, message: `Posting to ${platforms.join(", ")}…` });
      const { data } = await supabase.functions.invoke("zernio-push", {
        body: { action: "push_product", product_id: product.id, platforms, ig_format: igFormat, custom_caption: customCaption || "" },
      });

      if (data?.success && data.pushed > 0) {
        update(jobId, {
          status: "succeeded",
          progress: 100,
          message: `Pushed to ${platforms.join(", ")}`,
          ended_at: Date.now(),
        });
        notify("📌 Pushed", `${product.title || ""} → ${platforms.join(", ")}`);
      } else {
        update(jobId, {
          status: "failed",
          progress: 100,
          message: data?.errors?.[0] || data?.message || "Push failed.",
          ended_at: Date.now(),
        });
        notify("Push failed", product.title || "");
      }
    } catch (e: any) {
      update(jobId, { status: "failed", progress: 100, message: safeMsg(e), ended_at: Date.now() });
      notify("Push error", product.title || "");
    }
  })();

  return jobId;
}

export function clearFinishedJobs() {
  jobs.forEach((j, k) => {
    if (j.status === "succeeded" || j.status === "failed") jobs.delete(k);
  });
  emit();
}
