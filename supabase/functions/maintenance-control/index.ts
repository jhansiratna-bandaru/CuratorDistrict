import { createClient } from "npm:@supabase/supabase-js@2";
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), {
  status,
  headers: { ...corsHeaders, "Content-Type": "application/json", "Cache-Control": "no-store" },
});

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  const url = Deno.env.get("SUPABASE_URL");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
  if (!url || !serviceKey || !anonKey) return json({ error: "Service unavailable" }, 503);

  const admin = createClient(url, serviceKey);
  const { data: current, error: readError } = await admin
    .from("maintenance_control")
    .select("enabled, contact")
    .eq("singleton", true)
    .maybeSingle();
  if (readError) return json({ error: "Status unavailable" }, 503);

  if (req.method === "GET") return json(current ?? { enabled: false, contact: null });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  const authorization = req.headers.get("Authorization") ?? "";
  const caller = createClient(url, anonKey, { global: { headers: { Authorization: authorization } } });
  const { data: userData } = await caller.auth.getUser();
  if (!userData.user) return json({ error: "Unauthorized" }, 401);
  const { data: isAdmin } = await admin.rpc("has_role", { _user_id: userData.user.id, _role: "admin" });
  if (!isAdmin) return json({ error: "Forbidden" }, 403);

  const body = await req.json().catch(() => ({}));
  if (typeof body.enabled !== "boolean") return json({ error: "enabled must be a boolean" }, 400);
  const contact = typeof body.contact === "string" ? body.contact.trim().slice(0, 500) : current?.contact ?? null;
  const { error } = await admin.from("maintenance_control").update({
    enabled: body.enabled,
    contact: contact || null,
    updated_by: userData.user.id,
  }).eq("singleton", true);
  if (error) return json({ error: "Status could not be updated" }, 500);
  return json({ enabled: body.enabled, contact: contact || null });
});