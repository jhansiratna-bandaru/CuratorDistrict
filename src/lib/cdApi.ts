import { supabase } from "@/integrations/supabase/client";

export interface CdApiKey {
  key: string;
  name: string;
  owner_id?: string | null;
  enabled: boolean;
  created_at: string;
}

export const CD_API_KEYS_SETTING = "cd_api_keys";

export const CD_API_BASE = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/cd-api`;

export function newApiKey(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(24));
  return "cd_" + Array.from(bytes).map((b) => b.toString(16).padStart(2, "0")).join("");
}

export async function loadApiKeys(): Promise<CdApiKey[]> {
  const { data } = await supabase
    .from("admin_settings")
    .select("value")
    .eq("key", CD_API_KEYS_SETTING)
    .maybeSingle();
  if (!data?.value) return [];
  try {
    const parsed = JSON.parse(data.value);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export async function saveApiKeys(list: CdApiKey[]) {
  const { error } = await supabase
    .from("admin_settings")
    .upsert({ key: CD_API_KEYS_SETTING, value: JSON.stringify(list) }, { onConflict: "key" });
  if (error) throw error;
}
