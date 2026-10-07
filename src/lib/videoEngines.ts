// Video engine catalog shared by the admin Social Posts studio.
// Mirrors supabase/functions/_shared/video-engines.ts capabilities.

export type VideoEngineId = "seedance-2" | "seedance-25" | "omni" | "heygen";

export interface VideoEngine {
  id: VideoEngineId;
  label: string;
  blurb: string;
  durations: number[];
  aspects: string[];
  resolutions: string[];
  presenter: boolean;
  /** admin_settings keys that must exist for this engine to be usable */
  requiresKeys: string[];
}

export const VIDEO_ENGINES: VideoEngine[] = [
  {
    id: "seedance-2",
    label: "Seedance 2.0",
    blurb: "Cinematic product motion with native audio. Up to 15s, 1080p.",
    durations: [4, 5, 6, 8, 10, 12, 15],
    aspects: ["9:16", "16:9", "1:1", "4:3", "3:4", "21:9"],
    resolutions: ["480p", "720p", "1080p"],
    presenter: false,
    requiresKeys: [],
  },
  {
    id: "seedance-25",
    label: "Seedance 2.5",
    blurb: "Long-form multimodal cuts. Up to 30s, 720p.",
    durations: [4, 5, 6, 8, 10, 12, 15, 18, 20, 24, 30],
    aspects: ["9:16", "16:9", "1:1", "4:3", "3:4", "21:9"],
    resolutions: ["480p", "720p"],
    presenter: false,
    requiresKeys: [],
  },
  {
    id: "omni",
    label: "Google Omni",
    blurb: "Gemini/Veo product & lifestyle scenes with generated audio.",
    durations: [4, 6, 8],
    aspects: ["9:16", "16:9"],
    resolutions: ["720p", "1080p"],
    presenter: false,
    requiresKeys: [],
  },
  {
    id: "heygen",
    label: "HeyGen Avatar",
    blurb: "Talking presenter / spokesperson reading your script.",
    durations: [15, 30, 45, 60],
    aspects: ["9:16", "16:9", "1:1"],
    resolutions: ["720p", "1080p"],
    presenter: true,
    requiresKeys: ["heygen_api_key", "heygen_avatar_id", "heygen_voice_id"],
  },
];

export const getEngine = (id: VideoEngineId): VideoEngine =>
  VIDEO_ENGINES.find((e) => e.id === id) || VIDEO_ENGINES[0];

export const clampToEngine = <T,>(value: T, list: T[], fallback: T): T =>
  list.includes(value) ? value : fallback;
