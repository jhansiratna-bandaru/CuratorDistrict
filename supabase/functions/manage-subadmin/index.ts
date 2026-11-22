import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { enforceMaintenance } from "../_shared/maintenance.ts";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  const restricted = await enforceMaintenance(req);
  if (restricted) return restricted;

  const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
  const serviceRole = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const authHeader = req.headers.get("Authorization") ?? "";

  // Verify caller is an admin
  const userClient = createClient(supabaseUrl, Deno.env.get("SUPABASE_ANON_KEY")!, {
    global: { headers: { Authorization: authHeader } },
  });
  const { data: { user } } = await userClient.auth.getUser();
  if (!user) {
    return new Response(JSON.stringify({ error: "Unauthorized" }), { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } });
  }
  const admin = createClient(supabaseUrl, serviceRole);
  const { data: isAdmin } = await admin.rpc("has_role", { _user_id: user.id, _role: "admin" });
  if (!isAdmin) {
    return new Response(JSON.stringify({ error: "Forbidden" }), { status: 403, headers: { ...corsHeaders, "Content-Type": "application/json" } });
  }

  let body: any = {};
  try { body = await req.json(); } catch {}
  const { action } = body;
  if (body.pod_catalogue_mode !== undefined && !['approved', 'all'].includes(body.pod_catalogue_mode)) {
    return new Response(JSON.stringify({ error: 'Invalid catalogue choice' }), { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
  }

  try {
    if (action === "create") {
      const { email, password, display_name, shop_slug, amazon_tag, allowed_pages, store_type, is_customizable } = body;
      if (!email || !password || !display_name || !shop_slug) {
        return new Response(JSON.stringify({ error: "Missing required fields" }), { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } });
      }
      const slug = String(shop_slug).toLowerCase().replace(/[^a-z0-9-]/g, "-");

      const { data: created, error: createErr } = await admin.auth.admin.createUser({
        email, password, email_confirm: true,
      });
      if (createErr || !created.user) throw createErr ?? new Error("Failed to create user");
      const uid = created.user.id;

      // Remove default 'user' role auto-assigned by trigger and add subadmin
      await admin.from("user_roles").delete().eq("user_id", uid);
      const { error: roleErr } = await admin.from("user_roles").insert({ user_id: uid, role: "subadmin" });
      if (roleErr) throw roleErr;

      const { error: profErr } = await admin.from("subadmin_profiles").insert({
        user_id: uid,
        display_name,
        shop_slug: slug,
        amazon_tag: amazon_tag || null,
        store_type: store_type === "own" || is_customizable ? "own" : "affiliate",
        is_customizable: Boolean(is_customizable),
        pod_catalogue_mode: body.pod_catalogue_mode ?? 'approved',
        allowed_pages: allowed_pages?.length ? allowed_pages : ["products", "social", "analytics", "socials", "live"],
      });
      if (profErr) {
        await admin.auth.admin.deleteUser(uid);
        throw profErr;
      }
      return new Response(JSON.stringify({ success: true, user_id: uid }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }

    if (action === "list_emails") {
      const { data: profs } = await admin.from("subadmin_profiles").select("user_id");
      const emails: Record<string, string> = {};
      for (const p of profs ?? []) {
        const { data } = await admin.auth.admin.getUserById(p.user_id);
        if (data?.user?.email) emails[p.user_id] = data.user.email;
      }
      return new Response(JSON.stringify({ emails }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }

    if (action === "update") {
      const { email, user_id, display_name, shop_slug, amazon_tag, allowed_pages, is_active, password, store_type, is_customizable } = body;
      if (!user_id) return new Response(JSON.stringify({ error: "user_id required" }), { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } });
      const patch: Record<string, any> = {};
      if (body.pod_catalogue_mode !== undefined) patch.pod_catalogue_mode = body.pod_catalogue_mode;
      if (display_name !== undefined) patch.display_name = display_name;
      if (shop_slug !== undefined) patch.shop_slug = String(shop_slug).toLowerCase().replace(/[^a-z0-9-]/g, "-");
      if (amazon_tag !== undefined) patch.amazon_tag = amazon_tag || null;
      if (store_type !== undefined) patch.store_type = store_type === "own" ? "own" : "affiliate";
      if (allowed_pages !== undefined) patch.allowed_pages = allowed_pages;
      if (is_customizable !== undefined) { patch.is_customizable = Boolean(is_customizable); if (is_customizable) patch.store_type = "own"; }
      if (is_active !== undefined) patch.is_active = is_active;
      if (Object.keys(patch).length) {
        const { error } = await admin.from("subadmin_profiles").update(patch).eq("user_id", user_id);
        if (error) throw error;
      }
      const authPatch: Record<string, any> = {};
      if (password) authPatch.password = password;
      if (email) {
        const clean = String(email).trim().toLowerCase();
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clean)) throw new Error("Invalid email address");
        authPatch.email = clean;
        authPatch.email_confirm = true;
      }
      if (Object.keys(authPatch).length) {
        const { error: authErr } = await admin.auth.admin.updateUserById(user_id, authPatch);
        if (authErr) throw authErr;
      }
      return new Response(JSON.stringify({ success: true }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }

    if (action === "delete") {
      const { user_id } = body;
      if (!user_id) return new Response(JSON.stringify({ error: "user_id required" }), { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } });
      // products with owner_id get unassigned (set to null = main admin)
      await admin.from("products").update({ owner_id: null }).eq("owner_id", user_id);
      await admin.auth.admin.deleteUser(user_id);
      return new Response(JSON.stringify({ success: true }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }

    return new Response(JSON.stringify({ error: "Unknown action" }), { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } });
  } catch (e: any) {
    return new Response(JSON.stringify({ error: e?.message ?? String(e) }), { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } });
  }
});
