import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { requireAdmin, safeFetch } from "../_shared/caller.ts";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  const caller = await requireAdmin(req);
  if (caller instanceof Response) return caller;

  const json = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), {
      status,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });

  try {
    const body = await req.json().catch(() => ({}));
    const webhookUrl = typeof body?.webhook_url === "string" ? body.webhook_url.trim() : "";
    if (!/^https?:\/\/.+/i.test(webhookUrl)) {
      return json({ success: false, message: "A valid webhook_url is required" }, 400);
    }

    const payload = body?.payload && typeof body.payload === "object" ? body.payload : {};

    const res = await safeFetch(webhookUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });

    const text = await res.text();
    if (!res.ok) {
      return json({ success: false, status: res.status, message: text.slice(0, 500) || `n8n returned ${res.status}` });
    }
    return json({ success: true, status: res.status, response: text.slice(0, 2000) });
  } catch (e) {
    return json({ success: false, message: (e as Error)?.message || "Unexpected error" }, 500);
  }
});
