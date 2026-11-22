import { supabase } from "@/integrations/supabase/client";

/** A CD API key as the admin sees it: the full key is only shown once, when created. */
export interface CdApiKey {
  id: string;
  name: string;
  owner_id?: string | null;
  enabled: boolean;
  created_at: string;
  hint: string;
}

export const CD_API_KEYS_SETTING = "cd_api_keys";

export const CD_API_BASE = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/cd-api`;

export async function loadApiKeys(): Promise<CdApiKey[]> {
  const { data, error } = await (supabase.rpc as any)("admin_cd_api_keys");
  if (error) throw error;
  return ((data || []) as any[]).map((r) => ({ ...r, enabled: r.enabled !== false }));
}

/** Creates a key on the server and returns the full value (shown to the admin once). */
export async function createApiKey(name: string, ownerId: string | null = null): Promise<string> {
  const { data, error } = await (supabase.rpc as any)("admin_cd_api_key_create", { _name: name, _owner_id: ownerId });
  if (error) throw error;
  return data as string;
}

export async function setApiKeyEnabled(id: string, enabled: boolean) {
  const { error } = await (supabase.rpc as any)("admin_cd_api_key_update", { _id: id, _enabled: enabled, _delete: false });
  if (error) throw error;
}

export async function deleteApiKey(id: string) {
  const { error } = await (supabase.rpc as any)("admin_cd_api_key_update", { _id: id, _enabled: null, _delete: true });
  if (error) throw error;
}
