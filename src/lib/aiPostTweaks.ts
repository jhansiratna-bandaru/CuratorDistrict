import { supabase } from "@/integrations/supabase/client";
import type { PostFormat } from "@/lib/aiPostSkills";

/** Saved "edit this variant" instructions, one reusable prompt per format. */
export type TweakPresets = Record<PostFormat, string>;

export const AI_POST_TWEAKS_KEY = "ai_post_tweaks";

export const EMPTY_TWEAK_PRESETS: TweakPresets = {
  poster: "",
  carousel: "",
};

export async function loadTweakPresets(): Promise<TweakPresets> {
  const { data } = await supabase
    .from("admin_settings")
    .select("value")
    .eq("key", AI_POST_TWEAKS_KEY)
    .maybeSingle();
  if (!data?.value) return EMPTY_TWEAK_PRESETS;
  try {
    const parsed = JSON.parse(data.value);
    return {
      poster: String(parsed?.poster || ""),
      carousel: String(parsed?.carousel || ""),
    };
  } catch {
    return EMPTY_TWEAK_PRESETS;
  }
}

export async function saveTweakPresets(presets: TweakPresets) {
  const { error } = await supabase
    .from("admin_settings")
    .upsert({ key: AI_POST_TWEAKS_KEY, value: JSON.stringify(presets) }, { onConflict: "key" });
  if (error) throw error;
}
