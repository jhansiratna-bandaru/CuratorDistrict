import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { ENHANCE_STYLES, type EnhanceStyle } from "@/lib/enhanceStyles";

export const ENHANCE_STYLES_SETTING_KEY = "enhance_style_prompts";

const parse = (raw?: string | null): EnhanceStyle[] | null => {
  if (!raw) return null;
  try {
    const arr = JSON.parse(raw);
    if (!Array.isArray(arr)) return null;
    const clean = arr
      .filter((s) => s && typeof s.id === "string" && typeof s.prompt === "string" && s.prompt.trim())
      .map((s) => ({ id: s.id, label: String(s.label || s.id), prompt: s.prompt }));
    return clean.length ? clean : null;
  } catch {
    return null;
  }
};

/** Admin-editable enhancement presets; falls back to built-in defaults. */
export const useEnhanceStyles = () => {
  const qc = useQueryClient();
  const q = useQuery({
    queryKey: ["enhance-styles"],
    queryFn: async () => {
      const { data } = await supabase
        .from("admin_settings")
        .select("value")
        .eq("key", ENHANCE_STYLES_SETTING_KEY)
        .maybeSingle();
      return parse(data?.value) || ENHANCE_STYLES;
    },
    staleTime: 60_000,
  });
  const styles = q.data || ENHANCE_STYLES;
  const promptFor = (id?: string | null) => (styles.find((s) => s.id === id) || styles[0]).prompt;

  const save = async (next: EnhanceStyle[]) => {
    const value = JSON.stringify(next);
    const { data: existing } = await supabase
      .from("admin_settings").select("id").eq("key", ENHANCE_STYLES_SETTING_KEY).maybeSingle();
    const res = existing
      ? await supabase.from("admin_settings").update({ value }).eq("key", ENHANCE_STYLES_SETTING_KEY)
      : await supabase.from("admin_settings").insert({ key: ENHANCE_STYLES_SETTING_KEY, value });
    if (res.error) throw res.error;
    qc.setQueryData(["enhance-styles"], next);
  };

  return { styles, promptFor, save, loading: q.isLoading };
};
