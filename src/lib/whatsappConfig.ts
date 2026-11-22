import { supabase } from "@/integrations/supabase/client";
import { loadSecretStatus, saveSecret } from "@/lib/secretSettings";

export const WHATSAPP_CONFIG_KEY = "whatsapp_config";

export interface WhatsAppConfig {
  enabled: boolean;
  /** Comma / newline separated phone numbers (with country code) or group JIDs */
  recipients: string;
  /** Which image is attached to the WhatsApp message */
  imageMode: "share_card" | "post_image" | "template";
  /** Background used by the custom template (AI generated or uploaded) */
  templateBgUrl: string;
  /** Prompt kept so the admin can regenerate / tweak the template with AI */
  templatePrompt: string;
  headline: string;
  subline: string;
  textColor: string;
  accentColor: string;
  /** Extra line appended to the WhatsApp message text */
  captionSuffix: string;
}

export const DEFAULT_WHATSAPP_CONFIG: WhatsAppConfig = {
  enabled: false,
  recipients: "",
  imageMode: "share_card",
  templateBgUrl: "",
  templatePrompt:
    "Elegant editorial navy and gold gradient background for a shopping deal card, soft light, no text",
  headline: "{title}",
  subline: "Curated by Curator District",
  textColor: "#ffffff",
  accentColor: "#f4c95d",
  captionSuffix: "Tap the link to shop 👉 {link}",
};

export async function loadWhatsAppConfig(): Promise<WhatsAppConfig> {
  const { data } = await supabase
    .from("admin_settings")
    .select("value")
    .eq("key", WHATSAPP_CONFIG_KEY)
    .maybeSingle();
  if (!data?.value) return DEFAULT_WHATSAPP_CONFIG;
  try {
    return { ...DEFAULT_WHATSAPP_CONFIG, ...JSON.parse(data.value) };
  } catch {
    return DEFAULT_WHATSAPP_CONFIG;
  }
}

export async function saveWhatsAppConfig(cfg: WhatsAppConfig) {
  const { error } = await supabase
    .from("admin_settings")
    .upsert({ key: WHATSAPP_CONFIG_KEY, value: JSON.stringify(cfg) }, { onConflict: "key" });
  if (error) throw error;
}

export const parseRecipients = (raw: string) =>
  raw
    .split(/[\n,;]+/)
    .map((s) => s.trim())
    .filter(Boolean);

export const WASENDER_KEY_SETTING = "wasender_api_key";

/** Returns the masked hint (e.g. "••••1234") of the saved WaSender key, or "". The full key stays on the server. */
export async function loadWaSenderKey(): Promise<string> {
  const st = (await loadSecretStatus([WASENDER_KEY_SETTING]))[WASENDER_KEY_SETTING];
  return st?.isSet ? st.hint || "••••" : "";
}

/** Saves a newly typed key; a masked hint (unchanged field) is left alone. */
export async function saveWaSenderKey(key: string) {
  if (key.trim().startsWith("••")) return;
  await saveSecret(WASENDER_KEY_SETTING, key);
}
