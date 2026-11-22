import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

export interface Recipient { email: string; name: string | null; shop_name?: string | null; shop_slug?: string; status?: string; stage?: string; active?: boolean }
export interface Recipients { users: Recipient[]; curators: Recipient[]; applicants: Recipient[]; subscribers: Recipient[] }
export type Audience = "applicant" | "curator" | "user" | "subscriber" | "custom";

export interface EmailTemplate {
  id: string; name: string; category: string; subject: string; heading: string | null; body: string;
  button_label: string | null; button_url: string | null; updated_at: string;
}

export const CATEGORY_LABELS: Record<string, string> = {
  curator_outreach: "Curator outreach",
  curator_update: "Curator updates",
  customer: "Customers",
  alert: "Alerts",
  general: "General",
};

async function invoke<T>(body: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.functions.invoke("admin-email", { body });
  if (error) {
    let msg = error.message;
    try { const ctx = await (error as any).context?.json?.(); if (ctx?.error) msg = ctx.error; } catch { /* keep */ }
    throw new Error(msg);
  }
  if (data?.error) throw new Error(data.error);
  return data as T;
}

export const emailApi = {
  status: () => invoke<{ infra_ready: boolean; sender_ready: boolean }>({ action: "status" }),
  recipients: () => invoke<Recipients>({ action: "recipients" }),
  send: (payload: Record<string, unknown>) => invoke<{ ok: true; id: string }>({ action: "send", ...payload }),
};

export function useEmailStatus() {
  return useQuery({ queryKey: ["admin-email-status"], queryFn: emailApi.status, staleTime: 60_000, retry: 1 });
}

export function useRecipients(enabled = true) {
  return useQuery({ queryKey: ["admin-email-recipients"], queryFn: emailApi.recipients, enabled, staleTime: 5 * 60_000 });
}

export function useEmailTemplates() {
  return useQuery({
    queryKey: ["admin-email-templates"],
    queryFn: async () => {
      const { data, error } = await supabase.from("admin_email_templates").select("*").order("category").order("name");
      if (error) throw error;
      return (data || []) as EmailTemplate[];
    },
  });
}

export function useAdminSetting(key: string) {
  return useQuery({
    queryKey: ["admin-setting", key],
    queryFn: async () => {
      const { data } = await supabase.from("admin_settings").select("value").eq("key", key).maybeSingle();
      return data?.value ?? "";
    },
  });
}

export async function saveAdminSetting(key: string, value: string) {
  const { error } = await supabase.from("admin_settings").upsert({ key, value }, { onConflict: "key" });
  if (error) throw error;
}
