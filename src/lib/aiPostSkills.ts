import { supabase } from "@/integrations/supabase/client";

/** The only two creative formats. The master skill decides the rest. */
export type PostFormat = "poster" | "carousel";

export const POST_FORMATS: { id: PostFormat; label: string; hint: string }[] = [
  { id: "poster", label: "Poster", hint: "Single-frame creative chosen from the active master skill" },
  { id: "carousel", label: "Carousel", hint: "Multi-slide swipe post planned from the master skill" },
];

export interface MasterSkill {
  /** One document describing every post type, tone, layout and rules */
  guidelines: string;
  /** Style reference image URLs the AI mimics */
  styleRefs: string[];
  /** Slides generated for a carousel (2–10) */
  carouselSlides: number;
}

export const AI_MASTER_SKILL_KEY = "ai_master_skill";

export const DEFAULT_MASTER_SKILL: MasterSkill = {
  guidelines:
    "Tone: warm editorial, confident, never salesy. Never mention marketplaces or prices.\n\nPOSTER: one frame. Choose the strongest angle for the product — before/after contrast, a use-case moment, or a hero statement. Headline under 8 words, one supporting line under 14 words.\n\nCAROUSEL: slide 1 is a scroll-stopping hook (max 7 words), middle slides give one concrete benefit each (max 12 words), the final slide is a clear call to action pointing to Curator District.",
  styleRefs: [],
  carouselSlides: 4,
};

export async function loadMasterSkill(): Promise<MasterSkill> {
  const { data } = await supabase
    .from("admin_settings")
    .select("value")
    .eq("key", AI_MASTER_SKILL_KEY)
    .maybeSingle();
  if (!data?.value) return DEFAULT_MASTER_SKILL;
  try {
    const p = JSON.parse(data.value);
    return {
      guidelines: String(p?.guidelines || ""),
      styleRefs: Array.isArray(p?.styleRefs) ? p.styleRefs.filter((u: any) => typeof u === "string") : [],
      carouselSlides: Math.min(10, Math.max(2, Number(p?.carouselSlides) || 4)),
    };
  } catch {
    return DEFAULT_MASTER_SKILL;
  }
}

export async function saveMasterSkill(skill: MasterSkill) {
  const { error } = await supabase
    .from("admin_settings")
    .upsert({ key: AI_MASTER_SKILL_KEY, value: JSON.stringify(skill) }, { onConflict: "key" });
  if (error) throw error;
}
