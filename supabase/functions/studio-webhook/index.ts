// Outgoing webhook: Curator District -> Raw to Reel Studio.
// URL comes ONLY from the STUDIO_WEBHOOK_URL function secret (never hardcoded).
// Actions: status | test | send. Admin-only (same check as video-pipeline).
import { createClient } from "npm:@supabase/supabase-js@2";
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE_ROLE = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const SITE = "https://www.curatordistrict.com";
const NOT_CONFIGURED = "Raw to Reel Studio webhook is not configured — add STUDIO_WEBHOOK_URL to secrets";

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });

async function requireAdmin(req: Request, admin: any) {
  const auth = req.headers.get("authorization") || "";
  if (!auth.startsWith("Bearer ")) return { error: json({ success: false, message: "Unauthorized" }, 401) };
  const { data, error } = await admin.auth.getUser(auth.slice(7).trim());
  if (error || !data.user) return { error: json({ success: false, message: "Unauthorized" }, 401) };
  const { data: role } = await admin
    .from("user_roles").select("role").eq("user_id", data.user.id).eq("role", "admin").maybeSingle();
  if (!role) return { error: json({ success: false, message: "Forbidden" }, 403) };
  return { user: data.user };
}

const isUrl = (u: unknown): u is string => typeof u === "string" && /^https?:\/\//i.test(u);

async function post(url: string, payload: unknown) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 15000);
  try {
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
      signal: ctrl.signal,
    });
    const text = (await res.text()).slice(0, 500);
    if (!res.ok) console.error("[studio-webhook] studio returned", res.status, text);
    return { success: res.ok, studio_status: res.status, message: res.ok ? "Delivered" : text || `Studio returned ${res.status}` };
  } catch (e: any) {
    const msg = e?.name === "AbortError" ? "Studio did not respond within 15 seconds" : e?.message || String(e);
    console.error("[studio-webhook] delivery failed:", msg);
    return { success: false, studio_status: null, message: msg };
  } finally {
    clearTimeout(timer);
  }
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  const admin = createClient(SUPABASE_URL, SERVICE_ROLE, { auth: { autoRefreshToken: false, persistSession: false } });
  try {
    const auth = await requireAdmin(req, admin);
    if (auth.error) return auth.error;

    const body = await req.json().catch(() => ({}));
    const action = String(body.action || "send");
    const studioUrl = (Deno.env.get("STUDIO_WEBHOOK_URL") || "").trim();
    const makeUrl = (Deno.env.get("MAKE_REEL_WEBHOOK_URL") || "").trim();

    if (action === "status") {
      return json({ success: true, studio_configured: isUrl(studioUrl), make_configured: isUrl(makeUrl) });
    }

    if (!isUrl(studioUrl)) return json({ success: false, not_configured: true, message: NOT_CONFIGURED });

    if (action === "test") {
      const r = await post(studioUrl, { event: "cd.ping", timestamp: new Date().toISOString(), source: "curator-district", message: "Test ping from Curator District" });
      return json(r);
    }

    if (action !== "send") return json({ success: false, message: `Unknown action: ${action}` }, 400);

    const productId = String(body.product_id || "").trim();
    if (!/^[0-9a-f-]{36}$/i.test(productId)) return json({ success: false, message: "Valid product_id required" }, 400);
    const brief = String(body.brief || "").slice(0, 2000);
    const aspect = /^\d{1,2}:\d{1,2}$/.test(String(body.aspect_ratio || "")) ? String(body.aspect_ratio) : "9:16";

    const { data: p, error: productError } = await admin.from("products")
      .select("id, title, full_description, short_description, image_url, image_urls, slug")
      .eq("id", productId).maybeSingle();
    if (productError) {
      console.error("[studio-webhook] product lookup failed:", productError);
      return json({ success: false, message: "Could not load this product" }, 500);
    }
    if (!p) return json({ success: false, message: "Product not found" }, 404);

    const { data: vid } = await admin.from("product_ad_videos")
      .select("video_url, original_video_url, scene_plan").eq("product_id", productId)
      .order("created_at", { ascending: false }).limit(1).maybeSingle();
    const clips = new Set<string>();
    [vid?.video_url, vid?.original_video_url].forEach((u) => isUrl(u) && clips.add(u));
    const scenes = (vid?.scene_plan as any)?.scenes;
    if (Array.isArray(scenes)) scenes.forEach((s: any) => isUrl(s?.clip_url) && clips.add(s.clip_url));

    const images = [p.image_url, ...(Array.isArray(p.image_urls) ? p.image_urls : [])].filter(isUrl);
    const payload = {
      event: "cd.reel.request",
      timestamp: new Date().toISOString(),
      product: {
        id: p.id,
        title: p.title,
        description: p.full_description || p.short_description || "",
        page_url: `${SITE}/product/${p.id}`,
        main_image: isUrl(p.image_url) ? p.image_url : images[0] || null,
        image_urls: Array.from(new Set(images)),
      },
      raw_clips: Array.from(clips),
      aspect_ratio: aspect,
      brief,
    };
    return json(await post(studioUrl, payload));
  } catch (e: any) {
    console.error("[studio-webhook]", e);
    return json({ success: false, message: e?.message || String(e) }, 500);
  }
});
