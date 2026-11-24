import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { createClient } from "npm:@supabase/supabase-js@2";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const GRAPH = "https://graph.instagram.com/v23.0";
const ADMIN_SETTING = "meta_instagram_token";

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });

const slugify = (s: string) =>
  s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60);

async function graph(path: string, token: string) {
  const sep = path.includes("?") ? "&" : "?";
  const r = await fetch(`${GRAPH}${path}${sep}access_token=${encodeURIComponent(token)}`);
  const d = await r.json().catch(() => ({}));
  if (!r.ok || d?.error) throw new Error(d?.error?.message || `Instagram request failed (${r.status})`);
  return d;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  try {
    const db = createClient(SUPABASE_URL, SERVICE_KEY, { auth: { persistSession: false } });
    const jwt = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
    const { data: u } = await db.auth.getUser(jwt);
    if (!u?.user) return json({ error: "Sign in required" }, 401);
    const { data: isAdmin } = await db.rpc("has_role", { _user_id: u.user.id, _role: "admin" });
    const { data: isSub } = await db.rpc("has_role", { _user_id: u.user.id, _role: "subadmin" });
    if (!isAdmin && !isSub) return json({ error: "Admin or shop access required" }, 403);
    // Admins use the platform connection; each shop has its own private connection.
    const SETTING = isAdmin ? ADMIN_SETTING : `meta_instagram_token:${u.user.id}`;

    const body = await req.json().catch(() => ({}));
    const action = String(body.action || "status");

    const getSetting = async (k: string) =>
      (await db.from("admin_settings").select("value").eq("key", k).maybeSingle()).data?.value || "";
    const appId = await getSetting("meta_app_id");

    if (action === "get_config") {
      if (!isAdmin) return json({ error: "Admin access required" }, 403);
      return json({ app_id: appId, has_secret: !!(await getSetting("meta_app_secret")) });
    }
    if (action === "save_config") {
      if (!isAdmin) return json({ error: "Admin access required" }, 403);
      const id = String(body.app_id || "").trim();
      if (!/^\d{5,25}$/.test(id)) return json({ error: "App ID should be numbers only" }, 400);
      await db.from("admin_settings").upsert({ key: "meta_app_id", value: id }, { onConflict: "key" });
      const sec = String(body.app_secret || "").trim();
      if (sec) {
        if (!/^[a-f0-9]{20,64}$/i.test(sec)) return json({ error: "App Secret looks invalid" }, 400);
        await db.from("admin_settings").upsert({ key: "meta_app_secret", value: sec }, { onConflict: "key" });
      }
      return json({ saved: true });
    }
    if (action === "oauth_url") {
      if (!appId || !(await getSetting("meta_app_secret"))) {
        return json({
          error: isAdmin
            ? "Instagram sign-in isn't set up yet. Add the Instagram app ID and app secret in Admin → Meta app setup, then try again."
            : "Instagram sign-in isn't set up yet. Ask the Curator District team.",
          not_configured: true,
        }, 400);
      }
      const redirect = String(body.redirect_uri || "");
      if (!/^https?:\/\/[^/]+\/instagram\/callback$/.test(redirect)) return json({ error: "Invalid redirect" }, 400);
      const url = new URL("https://www.instagram.com/oauth/authorize");
      url.searchParams.set("client_id", appId);
      url.searchParams.set("redirect_uri", redirect);
      url.searchParams.set("response_type", "code");
      url.searchParams.set("scope", "instagram_business_basic");
      url.searchParams.set("state", String(body.state || ""));
      return json({ url: url.toString() });
    }
    if (action === "oauth_exchange") {
      const secret = await getSetting("meta_app_secret");
      if (!appId || !secret) return json({ error: "Instagram sign-in isn't set up yet. Please try again later.", not_configured: true }, 400);
      const form = new URLSearchParams({
        client_id: appId, client_secret: secret, grant_type: "authorization_code",
        redirect_uri: String(body.redirect_uri || ""), code: String(body.code || "").replace(/#_$/, ""),
      });
      const r = await fetch("https://api.instagram.com/oauth/access_token", { method: "POST", body: form });
      const short = await r.json().catch(() => ({}));
      if (!r.ok || !short.access_token) return json({ error: short?.error_message || short?.error?.message || "Instagram sign-in failed" }, 400);
      let token = short.access_token;
      const lr = await fetch(`https://graph.instagram.com/access_token?grant_type=ig_exchange_token&client_secret=${encodeURIComponent(secret)}&access_token=${encodeURIComponent(token)}`);
      const long = await lr.json().catch(() => ({}));
      if (lr.ok && long.access_token) token = long.access_token;
      const me = await graph("/me?fields=user_id,username,account_type", token);
      await db.from("admin_settings").upsert({ key: SETTING, value: token }, { onConflict: "key" });
      return json({ connected: true, username: me.username });
    }

    const loadToken = async () => {
      const { data } = await db.from("admin_settings").select("value").eq("key", SETTING).maybeSingle();
      return data?.value || "";
    };

    if (action === "save_token") {
      const token = String(body.token || "").trim();
      if (token.length < 20) return json({ error: "Paste a valid Instagram access token" }, 400);
      const me = await graph("/me?fields=user_id,username,account_type", token);
      await db.from("admin_settings").upsert({ key: SETTING, value: token }, { onConflict: "key" });
      return json({ connected: true, username: me.username, account_type: me.account_type });
    }

    if (action === "disconnect") {
      await db.from("admin_settings").delete().eq("key", SETTING);
      return json({ connected: false });
    }

    const token = await loadToken();
    if (action === "status") {
      const signin_ready = !!appId && !!(await getSetting("meta_app_secret"));
      if (!token) return json({ connected: false, signin_ready });
      try {
        const me = await graph("/me?fields=username,account_type,media_count", token);
        return json({ connected: true, signin_ready, ...me });
      } catch (e) {
        return json({ connected: false, signin_ready, error: (e as Error).message });
      }
    }
    if (!token) return json({ error: "Connect your Instagram account first" }, 400);

    if (action === "list_media") {
      const after = body.after ? `&after=${encodeURIComponent(String(body.after))}` : "";
      const d = await graph(
        `/me/media?fields=id,caption,media_type,media_url,thumbnail_url,permalink,timestamp,children{media_url,media_type,thumbnail_url}&limit=24${after}`,
        token,
      );
      return json({ media: d.data || [], next: d.paging?.cursors?.after && d.paging?.next ? d.paging.cursors.after : null });
    }

    if (action === "import_media") {
      const id = String(body.media_id || "");
      if (!/^\d+$/.test(id)) return json({ error: "Invalid post" }, 400);
      const m = await graph(`/${id}?fields=id,caption,media_type,media_url,thumbnail_url,permalink,children{media_url,media_type,thumbnail_url}`, token);
      const imgs: string[] = [];
      const pick = (x: any) => (x.media_type === "VIDEO" ? x.thumbnail_url : x.media_url);
      if (m.children?.data?.length) m.children.data.forEach((c: any) => pick(c) && imgs.push(pick(c)));
      else if (pick(m)) imgs.push(pick(m));
      if (!imgs.length) return json({ error: "This post has no usable image" }, 400);

      // Instagram media URLs expire, so copy images into our storage.
      const stored: string[] = [];
      for (const [i, src] of imgs.slice(0, 10).entries()) {
        try {
          const r = await fetch(src);
          if (!r.ok) continue;
          const buf = new Uint8Array(await r.arrayBuffer());
          const path = `instagram/${m.id}-${i}.jpg`;
          const { error } = await db.storage.from("product-images").upload(path, buf, { contentType: "image/jpeg", upsert: true });
          if (error) { stored.push(src); continue; }
          stored.push(db.storage.from("product-images").getPublicUrl(path).data.publicUrl);
        } catch { /* skip */ }
      }
      if (!stored.length) return json({ error: "Could not copy the post images" }, 400);

      const caption = String(m.caption || "").trim();
      const title = String(body.title || "").trim() || caption.split("\n")[0].replace(/#\S+/g, "").trim().slice(0, 120) || "Instagram pick";
      const tags = Array.from(caption.matchAll(/#(\w+)/g)).map((x) => x[1].toLowerCase()).slice(0, 15);
      const { data: product, error } = await db.from("products").insert({
        title,
        slug: `${slugify(title)}-${Date.now().toString(36)}`,
        short_description: caption.replace(/#\S+/g, "").trim().slice(0, 300) || null,
        image_url: stored[0],
        image_urls: stored,
        category_id: body.category_id || null,
        tags: tags.length ? tags : null,
        is_hidden: !body.affiliate_url,
        owner_id: isAdmin ? null : u.user.id,
      }).select().single();
      if (error) return json({ error: error.message }, 400);

      if (body.affiliate_url) {
        const { data: p } = await db.from("platforms").select("id").eq("is_active", true).limit(1).maybeSingle();
        if (p?.id) {
          await db.from("platform_listings").insert({
            product_id: product.id,
            platform_id: body.platform_id || p.id,
            price: Number(body.price || 0),
            affiliate_url: String(body.affiliate_url),
          });
        }
      }
      return json({ product, hidden: !body.affiliate_url });
    }

    return json({ error: "Unknown action" }, 400);
  } catch (e) {
    return json({ error: (e as Error).message || "Unexpected error" }, 500);
  }
});
