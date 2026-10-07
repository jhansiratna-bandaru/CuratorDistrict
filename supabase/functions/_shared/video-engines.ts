// Shared multi-engine video generation layer.
// Engines: Seedance 2.0 / 2.5 (fal), Google Omni (Veo via Lovable AI Gateway or
// a Google AI Studio key) and HeyGen (talking avatar / presenter).

export type EngineId = "seedance-2" | "seedance-25" | "omni" | "heygen";

export interface EngineCap {
  id: EngineId;
  label: string;
  durations: number[];
  aspects: string[];
  resolutions: string[];
  needsImage: boolean;
  presenter: boolean;
}

export const ENGINES: Record<EngineId, EngineCap> = {
  "seedance-2": {
    id: "seedance-2",
    label: "Seedance 2.0",
    durations: [4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15],
    aspects: ["9:16", "16:9", "1:1", "4:3", "3:4", "21:9"],
    resolutions: ["480p", "720p", "1080p"],
    needsImage: true,
    presenter: false,
  },
  "seedance-25": {
    id: "seedance-25",
    label: "Seedance 2.5",
    durations: [4, 5, 6, 8, 10, 12, 15, 18, 20, 24, 30],
    aspects: ["9:16", "16:9", "1:1", "4:3", "3:4", "21:9"],
    resolutions: ["480p", "720p"],
    needsImage: true,
    presenter: false,
  },
  omni: {
    id: "omni",
    label: "Google Omni (Veo)",
    durations: [4, 6, 8],
    aspects: ["9:16", "16:9"],
    resolutions: ["720p", "1080p"],
    needsImage: false,
    presenter: false,
  },
  heygen: {
    id: "heygen",
    label: "HeyGen Avatar",
    durations: [15, 30, 45, 60],
    aspects: ["9:16", "16:9", "1:1"],
    resolutions: ["720p", "1080p"],
    needsImage: false,
    presenter: true,
  },
};

const FAL_MODELS: Record<string, { submit: string; queue: string }> = {
  "seedance-2": {
    submit: "bytedance/seedance-2.0/reference-to-video",
    queue: "bytedance/seedance-2.0",
  },
  "seedance-25": {
    submit: "bytedance/seedance-2.5/reference-to-video",
    queue: "bytedance/seedance-2.5",
  },
};

export function pick<T>(value: T, list: T[], fallback: T): T {
  return list.includes(value) ? value : fallback;
}

export interface EngineKeys {
  FAL_KEY?: string | null;
  HEYGEN_API_KEY?: string | null;
  GOOGLE_API_KEY?: string | null;
  LOVABLE_API_KEY?: string | null;
  heygenAvatarId?: string | null;
  heygenVoiceId?: string | null;
  omniModel?: string | null;
}

export interface SubmitOpts {
  engine: EngineId;
  prompt: string;
  script?: string;
  imageUrls?: string[];
  duration: number;
  aspect: string;
  resolution: string;
  generateAudio?: boolean;
  keys: EngineKeys;
}

export interface JobRef {
  jobId: string | null;
  statusUrl: string | null;
  responseUrl: string | null;
}

export interface PollResult {
  status: "processing" | "ready" | "failed";
  videoUrl?: string;
  message?: string;
}

const dims = (aspect: string, resolution: string) => {
  const short = resolution === "1080p" ? 1080 : resolution === "480p" ? 480 : 720;
  const long = Math.round((short * 16) / 9);
  if (aspect === "16:9") return { width: long, height: short };
  if (aspect === "1:1") return { width: short, height: short };
  return { width: short, height: long }; // 9:16 default
};

export async function submitJob(opts: SubmitOpts): Promise<JobRef> {
  const cap = ENGINES[opts.engine];
  if (!cap) throw new Error(`Unknown video engine: ${opts.engine}`);
  const duration = pick(opts.duration, cap.durations, cap.durations[0]);
  const aspect = pick(opts.aspect, cap.aspects, cap.aspects[0]);
  const resolution = pick(opts.resolution, cap.resolutions, cap.resolutions[0]);

  // ---------- Seedance (fal queue) ----------
  if (opts.engine === "seedance-2" || opts.engine === "seedance-25") {
    const key = opts.keys.FAL_KEY;
    if (!key) throw new Error("Seedance is not configured (missing video engine key).");
    const model = FAL_MODELS[opts.engine];
    const refs = (opts.imageUrls || [])
      .filter((u) => typeof u === "string" && /^https?:\/\//.test(u))
      .filter((u, i, a) => a.indexOf(u) === i)
      .slice(0, 4);
    const resp = await fetch(`https://queue.fal.run/${model.submit}`, {
      method: "POST",
      headers: { Authorization: `Key ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        prompt: opts.prompt,
        ...(refs.length ? { image_urls: refs } : {}),
        duration: String(duration),
        aspect_ratio: aspect,
        resolution,
        generate_audio: opts.generateAudio !== false,
      }),
    });
    const text = await resp.text();
    if (!resp.ok) {
      console.error(`[video-engines] fal submit failed (${resp.status}) model=${model.submit}`, text.slice(0, 800));
      throw new Error(`Seedance error (${resp.status}): ${text.slice(0, 300)}`);
    }
    const j = JSON.parse(text);
    return {
      jobId: j.request_id || null,
      statusUrl: j.status_url || (j.request_id ? `https://queue.fal.run/${model.queue}/requests/${j.request_id}/status` : null),
      responseUrl: j.response_url || (j.request_id ? `https://queue.fal.run/${model.queue}/requests/${j.request_id}` : null),
    };
  }

  // ---------- HeyGen (talking avatar) ----------
  if (opts.engine === "heygen") {
    const key = opts.keys.HEYGEN_API_KEY;
    if (!key) throw new Error("HeyGen is not connected. Add your API key in Integrations.");
    const avatarId = opts.keys.heygenAvatarId;
    const voiceId = opts.keys.heygenVoiceId;
    if (!avatarId || !voiceId) throw new Error("HeyGen avatar / voice is not set. Configure it in Integrations.");
    const { width, height } = dims(aspect, resolution);
    const inputText = (opts.script || opts.prompt || "").slice(0, 1500);
    const resp = await fetch("https://api.heygen.com/v2/video/generate", {
      method: "POST",
      headers: { "X-Api-Key": key, "Content-Type": "application/json" },
      body: JSON.stringify({
        video_inputs: [
          {
            character: { type: "avatar", avatar_id: avatarId, avatar_style: "normal" },
            voice: { type: "text", input_text: inputText, voice_id: voiceId },
            ...(opts.imageUrls?.[0]
              ? { background: { type: "image", url: opts.imageUrls[0] } }
              : {}),
          },
        ],
        dimension: { width, height },
      }),
    });
    const text = await resp.text();
    if (!resp.ok) throw new Error(`HeyGen error (${resp.status}): ${text.slice(0, 300)}`);
    const j = JSON.parse(text);
    const videoId = j?.data?.video_id || j?.video_id;
    if (!videoId) throw new Error(`HeyGen did not return a video id: ${text.slice(0, 200)}`);
    return {
      jobId: videoId,
      statusUrl: `https://api.heygen.com/v1/video_status.get?video_id=${videoId}`,
      responseUrl: null,
    };
  }

  // ---------- Google Omni (Veo) ----------
  const model = opts.keys.omniModel || "google/veo-3.1-lite";
  const gk = opts.keys.GOOGLE_API_KEY;
  if (gk) {
    const gModel = model.replace(/^google\//, "");
    const resp = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${gModel}:predictLongRunning`,
      {
        method: "POST",
        headers: { "x-goog-api-key": gk, "Content-Type": "application/json" },
        body: JSON.stringify({
          instances: [{ prompt: opts.prompt }],
          parameters: {
            durationSeconds: duration,
            aspectRatio: aspect,
            resolution,
            sampleCount: 1,
            generateAudio: opts.generateAudio !== false,
          },
        }),
      },
    );
    const text = await resp.text();
    if (!resp.ok) throw new Error(`Google Omni error (${resp.status}): ${text.slice(0, 300)}`);
    const j = JSON.parse(text);
    if (!j.name) throw new Error("Google Omni did not return an operation id");
    return {
      jobId: j.name,
      statusUrl: `https://generativelanguage.googleapis.com/v1beta/${j.name}`,
      responseUrl: "google",
    };
  }

  const lk = opts.keys.LOVABLE_API_KEY;
  if (!lk) throw new Error("Google Omni is not configured.");
  const resp = await fetch("https://ai.gateway.lovable.dev/v1/videos", {
    method: "POST",
    headers: { Authorization: `Bearer ${lk}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      model: model.startsWith("google/") ? model : `google/${model}`,
      instances: [{ prompt: opts.prompt }],
      parameters: {
        durationSeconds: resolution === "1080p" ? 8 : duration,
        resolution,
        aspectRatio: aspect,
        sampleCount: 1,
        generateAudio: opts.generateAudio !== false,
      },
    }),
  });
  const text = await resp.text();
  if (!resp.ok) throw new Error(`Google Omni error (${resp.status}): ${text.slice(0, 300)}`);
  const j = JSON.parse(text);
  return {
    jobId: j.id || null,
    statusUrl: j.id ? `https://ai.gateway.lovable.dev/v1/videos/${j.id}` : null,
    responseUrl: "gateway",
  };
}

export async function pollJob(
  engine: EngineId,
  ref: JobRef,
  keys: EngineKeys,
): Promise<PollResult> {
  if (!ref.statusUrl) return { status: "failed", message: "Missing job reference." };

  if (engine === "seedance-2" || engine === "seedance-25") {
    const r = await fetch(ref.statusUrl, { headers: { Authorization: `Key ${keys.FAL_KEY}` } });
    const t = await r.text();
    if (!r.ok) return { status: "failed", message: `Status error (${r.status}): ${t.slice(0, 200)}` };
    const s = JSON.parse(t);
    const st = String(s.status || "").toUpperCase();
    if (st === "COMPLETED") {
      const rr = await fetch(ref.responseUrl || ref.statusUrl, { headers: { Authorization: `Key ${keys.FAL_KEY}` } });
      const rt = await rr.text();
      if (!rr.ok) return { status: "failed", message: `Result error (${rr.status})` };
      const res = JSON.parse(rt);
      const url = res?.video?.url || (Array.isArray(res?.videos) ? res.videos[0]?.url : null) || res?.url;
      return url ? { status: "ready", videoUrl: url } : { status: "failed", message: "No video output" };
    }
    if (st === "FAILED" || st === "CANCELED") {
      return { status: "failed", message: `Generation ${st.toLowerCase()}` };
    }
    return { status: "processing", message: st === "IN_QUEUE" ? "Queued…" : "Rendering…" };
  }

  if (engine === "heygen") {
    const r = await fetch(ref.statusUrl, { headers: { "X-Api-Key": keys.HEYGEN_API_KEY || "" } });
    const t = await r.text();
    if (!r.ok) return { status: "failed", message: `HeyGen status error (${r.status})` };
    const d = JSON.parse(t)?.data || {};
    if (d.status === "completed" && d.video_url) return { status: "ready", videoUrl: d.video_url };
    if (d.status === "failed") return { status: "failed", message: d?.error?.message || "HeyGen generation failed" };
    return { status: "processing", message: "Avatar rendering…" };
  }

  // Google Omni
  if (ref.responseUrl === "google") {
    const r = await fetch(ref.statusUrl, { headers: { "x-goog-api-key": keys.GOOGLE_API_KEY || "" } });
    const t = await r.text();
    if (!r.ok) return { status: "failed", message: `Omni status error (${r.status})` };
    const op = JSON.parse(t);
    if (!op.done) return { status: "processing", message: "Generating scene…" };
    if (op.error) return { status: "failed", message: op.error?.message || "Omni generation failed" };
    const v =
      op?.response?.generateVideoResponse?.generatedSamples?.[0]?.video?.uri ||
      op?.response?.videos?.[0]?.uri ||
      op?.response?.predictions?.[0]?.videoUri;
    return v ? { status: "ready", videoUrl: v } : { status: "failed", message: "No video in Omni response" };
  }

  const r = await fetch(ref.statusUrl, { headers: { Authorization: `Bearer ${keys.LOVABLE_API_KEY}` } });
  const t = await r.text();
  if (!r.ok) return { status: "failed", message: `Omni status error (${r.status})` };
  const job = JSON.parse(t);
  if (job.status === "completed") {
    return { status: "ready", videoUrl: `https://ai.gateway.lovable.dev/v1/videos/${job.id}/content` };
  }
  if (job.status === "failed") {
    return { status: "failed", message: job?.error?.message || "Omni generation failed" };
  }
  return { status: "processing", message: "Generating scene…" };
}

/** Download the finished clip and mirror it into the ad-videos bucket. */
export async function mirrorToStorage(
  admin: any,
  engine: EngineId,
  url: string,
  path: string,
  keys: EngineKeys,
): Promise<string> {
  try {
    const headers: Record<string, string> = {};
    if (url.includes("ai.gateway.lovable.dev")) headers.Authorization = `Bearer ${keys.LOVABLE_API_KEY}`;
    if (url.includes("generativelanguage.googleapis.com")) headers["x-goog-api-key"] = keys.GOOGLE_API_KEY || "";
    const r = await fetch(url, { headers });
    if (!r.ok) return url;
    const buf = new Uint8Array(await r.arrayBuffer());
    const up = await admin.storage.from("ad-videos").upload(path, buf, {
      contentType: "video/mp4",
      upsert: true,
    });
    if (up.error) return url;
    const { data } = admin.storage.from("ad-videos").getPublicUrl(path);
    return data?.publicUrl || url;
  } catch (_e) {
    return url;
  }
}

/** Read engine credentials from env + admin_settings. */
export async function loadEngineKeys(admin: any): Promise<EngineKeys> {
  const { data } = await admin
    .from("admin_settings")
    .select("key, value")
    .in("key", ["heygen_api_key", "heygen_avatar_id", "heygen_voice_id", "google_omni_api_key", "google_omni_model"]);
  const get = (k: string) => data?.find((r: any) => r.key === k)?.value || null;
  return {
    FAL_KEY: Deno.env.get("FAL_KEY") || Deno.env.get("FAL_API_KEY") || null,
    LOVABLE_API_KEY: Deno.env.get("LOVABLE_API_KEY") || null,
    HEYGEN_API_KEY: get("heygen_api_key"),
    heygenAvatarId: get("heygen_avatar_id"),
    heygenVoiceId: get("heygen_voice_id"),
    GOOGLE_API_KEY: get("google_omni_api_key"),
    omniModel: get("google_omni_model") || "google/veo-3.1-lite",
  };
}
