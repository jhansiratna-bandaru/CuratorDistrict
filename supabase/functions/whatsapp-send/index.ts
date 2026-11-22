import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { requireAdmin } from "../_shared/caller.ts";

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });

const WASENDER_URL = Deno.env.get("WASENDER_API_URL") || "https://wasenderapi.com/api/send-message";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  const caller = await requireAdmin(req);
  if (caller instanceof Response) return caller;

  try {
    let apiKey = Deno.env.get("WASENDER_API_KEY") || "";
    if (!apiKey) {
      // Fall back to the key configured in the admin WhatsApp Integration page
      try {
        const url = Deno.env.get("SUPABASE_URL")!;
        const svc = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
        const res = await fetch(
          `${url}/rest/v1/admin_settings?key=eq.wasender_api_key&select=value`,
          { headers: { apikey: svc, Authorization: `Bearer ${svc}` } },
        );
        const rows = await res.json().catch(() => []);
        apiKey = (Array.isArray(rows) && rows[0]?.value ? String(rows[0].value) : "").trim();
      } catch (_) { /* ignore */ }
    }
    if (!apiKey)
      return json({ success: false, message: "WaSender API key not configured — add it in Admin → WhatsApp Integration" });

    const body = await req.json().catch(() => ({} as any));
    const action = typeof body.action === "string" ? body.action : "send";
    const to: string[] = Array.isArray(body.to)
      ? body.to.map((t: unknown) => String(t).trim()).filter(Boolean)
      : typeof body.to === "string" && body.to.trim()
        ? [body.to.trim()]
        : [];
    const text = typeof body.text === "string" ? body.text.slice(0, 4000) : "";
    const imageUrl = typeof body.image_url === "string" && body.image_url.startsWith("http") ? body.image_url : "";

    if (action === "test_connection") {
      return json({ success: true, message: "WaSender API key is set" });
    }

    if (!to.length) return json({ success: false, message: "No WhatsApp recipients configured" });
    if (!text && !imageUrl) return json({ success: false, message: "Nothing to send" });

    const results: { to: string; ok: boolean; message: string }[] = [];

    for (const recipient of to) {
      try {
        const res = await fetch(WASENDER_URL, {
          method: "POST",
          headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
          body: JSON.stringify(
            imageUrl ? { to: recipient, text, imageUrl } : { to: recipient, text },
          ),
        });
        const data = await res.json().catch(() => ({} as any));
        const ok = res.ok && data?.success !== false;
        results.push({
          to: recipient,
          ok,
          message: ok ? "sent" : data?.message || `HTTP ${res.status}`,
        });
      } catch (e) {
        results.push({ to: recipient, ok: false, message: String(e) });
      }
    }

    const sent = results.filter((r) => r.ok).length;
    return json({
      success: sent > 0,
      sent,
      results,
      message: sent > 0 ? `Sent to ${sent}/${results.length} WhatsApp recipient(s)` : results[0]?.message || "WhatsApp send failed",
    });
  } catch (e) {
    return json({ success: false, message: String(e) }, 500);
  }
});
