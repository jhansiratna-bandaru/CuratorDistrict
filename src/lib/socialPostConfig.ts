import { supabase } from "@/integrations/supabase/client";

/** Saved defaults for the admin Social Posts studio (Configuration subpage). */
export interface SocialStudioConfig {
  format: "static" | "reel" | "story" | "carousel";
  platforms: string[];
  engineId: string;
  duration: number;
  resolution: string;
  aspect: string;
  audioMode: string;
  musicStyle: string;
  videoStyle: string;
  brief: Record<string, any>;
}

export const SOCIAL_STUDIO_CONFIG_KEY = "social_studio_config";

export const DEFAULT_SOCIAL_STUDIO_CONFIG: SocialStudioConfig = {
  format: "reel",
  platforms: ["instagram"],
  engineId: "seedance-2",
  duration: 5,
  resolution: "1080p",
  aspect: "9:16",
  audioMode: "voiceover",
  musicStyle: "upbeat-pop",
  videoStyle: "premium-studio",
  brief: {},
};

export async function loadSocialStudioConfig(): Promise<SocialStudioConfig> {
  const { data } = await supabase
    .from("admin_settings")
    .select("value")
    .eq("key", SOCIAL_STUDIO_CONFIG_KEY)
    .maybeSingle();
  if (!data?.value) return DEFAULT_SOCIAL_STUDIO_CONFIG;
  try {
    return { ...DEFAULT_SOCIAL_STUDIO_CONFIG, ...JSON.parse(data.value) };
  } catch {
    return DEFAULT_SOCIAL_STUDIO_CONFIG;
  }
}

export async function saveSocialStudioConfig(cfg: SocialStudioConfig) {
  const { error } = await supabase
    .from("admin_settings")
    .upsert({ key: SOCIAL_STUDIO_CONFIG_KEY, value: JSON.stringify(cfg) }, { onConflict: "key" });
  if (error) throw error;
}
