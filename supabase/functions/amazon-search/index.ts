import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { createHmac } from "https://deno.land/std@0.177.0/node/crypto.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const supabase = createClient(supabaseUrl, serviceRoleKey);

  // Verify admin
  const authHeader = req.headers.get("Authorization");
  if (!authHeader) {
    return new Response(JSON.stringify({ error: "Unauthorized" }), { status: 401, headers: corsHeaders });
  }
  const token = authHeader.replace("Bearer ", "");
  const { data: { user }, error: authError } = await supabase.auth.getUser(token);
  if (authError || !user) {
    return new Response(JSON.stringify({ error: "Unauthorized" }), { status: 401, headers: corsHeaders });
  }
  const { data: isAdmin } = await supabase.rpc("has_role", { _user_id: user.id, _role: "admin" });
  if (!isAdmin) {
    return new Response(JSON.stringify({ error: "Forbidden" }), { status: 403, headers: corsHeaders });
  }

  const body = await req.json();
  const { action } = body;

  try {
    if (action === "save_credentials") {
      const { associate_tag, access_key, secret_key, marketplace } = body;
      // Masked values ("••••1234") mean "unchanged" — keys are never sent back in full.
      const fresh = (v: unknown) => typeof v === "string" && v.trim() !== "" && !v.trim().startsWith("••");
      const settings = [
        { key: "amazon_associate_tag", value: String(associate_tag ?? "").trim() },
        ...(fresh(access_key) ? [{ key: "amazon_access_key", value: String(access_key).trim() }] : []),
        ...(fresh(secret_key) ? [{ key: "amazon_secret_key", value: String(secret_key).trim() }] : []),
        { key: "amazon_marketplace", value: marketplace || "www.amazon.com" },
      ];
      const { error: saveErr } = await supabase.from("admin_settings").upsert(settings, { onConflict: "key" });
      if (saveErr) {
        return new Response(JSON.stringify({ success: false, error: saveErr.message }), {
          status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      return new Response(JSON.stringify({ success: true, message: "Amazon credentials saved" }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (action === "get_credentials") {
      const { data } = await supabase
        .from("admin_settings")
        .select("key, value")
        .in("key", ["amazon_associate_tag", "amazon_access_key", "amazon_secret_key", "amazon_marketplace"]);
      const creds: Record<string, string> = {};
      const mask = (v: string) => (v ? "••••" + (v.length > 8 ? v.slice(-4) : "") : "");
      data?.forEach((d: any) => {
        creds[d.key] = d.key === "amazon_access_key" || d.key === "amazon_secret_key" ? mask(String(d.value || "")) : d.value;
      });
      return new Response(JSON.stringify({ success: true, credentials: creds }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (action === "test_connection") {
      const { data } = await supabase
        .from("admin_settings")
        .select("key, value")
        .in("key", ["amazon_associate_tag", "amazon_access_key", "amazon_secret_key", "amazon_marketplace"]);
      const creds: Record<string, string> = {};
      data?.forEach((d: any) => { creds[d.key] = d.value; });
      
      if (!creds.amazon_associate_tag || !creds.amazon_access_key || !creds.amazon_secret_key) {
        return new Response(JSON.stringify({ success: false, message: "Missing credentials" }), {
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      return new Response(JSON.stringify({ 
        success: true, 
        message: "Credentials configured",
        tag: creds.amazon_associate_tag,
        marketplace: creds.amazon_marketplace || "www.amazon.com"
      }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    return new Response(JSON.stringify({ error: "Unknown action" }), {
      status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (err: any) {
    return new Response(JSON.stringify({ error: err.message }), {
      status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
