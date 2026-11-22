import type { SupabaseClient } from "npm:@supabase/supabase-js@2";

const FUNCTIONS_URL = `${Deno.env.get("SUPABASE_URL")}/functions/v1`;

/** Sending is ready once the email queue tables and the app-email sender function both exist. */
export async function senderStatus(db: SupabaseClient) {
  const { error: infraErr } = await db.from("email_send_state").select("id").limit(1);
  const infraReady = !infraErr;
  let senderReady = false;
  try {
    const r = await fetch(`${FUNCTIONS_URL}/send-transactional-email`, { method: "OPTIONS" });
    senderReady = r.status !== 404;
    await r.body?.cancel();
  } catch { senderReady = false; }
  return { infra_ready: infraReady, sender_ready: infraReady && senderReady };
}

export interface AdminMessageData { subject: string; heading: string | null; body: string; buttonLabel: string | null; buttonUrl: string | null }

/** Sends one "admin-message" email to exactly one recipient. Returns null on success, else the reason. */
export async function sendAdminMessage(to: string, idempotencyKey: string, templateData: AdminMessageData): Promise<string | null> {
  const res = await fetch(`${FUNCTIONS_URL}/send-transactional-email`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")}` },
    body: JSON.stringify({ templateName: "admin-message", recipientEmail: to, idempotencyKey, templateData }),
  });
  const text = await res.text();
  if (res.ok) return null;
  let reason = "The email could not be sent";
  try { reason = JSON.parse(text)?.error || reason; } catch { /* keep default */ }
  return String(reason).slice(0, 500);
}
