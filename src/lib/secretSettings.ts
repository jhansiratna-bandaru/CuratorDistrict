import { supabase } from "@/integrations/supabase/client";

/**
 * Saved API keys are write-only: the browser can learn whether one is saved
 * (and its last 4 characters) but never reads the full value back.
 */
export type SecretStatus = Record<string, { isSet: boolean; hint: string | null }>;

export async function loadSecretStatus(keys: string[]): Promise<SecretStatus> {
  const { data, error } = await (supabase.rpc as any)("admin_secret_status", { _keys: keys });
  if (error) throw error;
  const out: SecretStatus = {};
  for (const k of keys) out[k] = { isSet: false, hint: null };
  for (const r of (data || []) as any[]) out[r.key] = { isSet: !!r.is_set, hint: r.hint ?? null };
  return out;
}

/** Saves or replaces a key. An empty value removes it. */
export async function saveSecret(key: string, value: string) {
  const { error } = await (supabase.rpc as any)("admin_set_secret", { _key: key, _value: value });
  if (error) throw error;
}

/** Placeholder text for a write-only key field. */
export const secretPlaceholder = (s: { isSet: boolean; hint: string | null } | undefined, empty: string) =>
  s?.isSet ? `Saved ${s.hint ?? "••••"} — paste a new key to replace` : empty;
