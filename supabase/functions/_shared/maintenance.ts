import { createClient } from "npm:@supabase/supabase-js@2";
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";

const maintenanceResponse = () => new Response(
  JSON.stringify({ error: "Security maintenance is active", maintenance: true }),
  {
    status: 503,
    headers: { ...corsHeaders, "Content-Type": "application/json", "Retry-After": "300" },
  },
);

export async function enforceMaintenance(req: Request): Promise<Response | null> {
  const url = Deno.env.get("SUPABASE_URL");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
  if (!url || !serviceKey) return maintenanceResponse();

  const admin = createClient(url, serviceKey);
  const { data, error } = await admin
    .from("maintenance_control")
    .select("enabled")
    .eq("singleton", true)
    .maybeSingle();

  if (error || !data?.enabled) return null;

  const authorization = req.headers.get("Authorization") ?? "";
  if (authorization && anonKey) {
    const caller = createClient(url, anonKey, { global: { headers: { Authorization: authorization } } });
    const { data: userData } = await caller.auth.getUser();
    if (userData.user) {
      const { data: isAdmin } = await admin.rpc("has_role", { _user_id: userData.user.id, _role: "admin" });
      if (isAdmin) return null;
    }
  }

  return maintenanceResponse();
}