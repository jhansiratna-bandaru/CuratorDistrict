import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { createClient } from "npm:@supabase/supabase-js@2";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

const admin = () =>
  createClient(SUPABASE_URL, SERVICE_KEY, { auth: { persistSession: false } });

const headers = { ...corsHeaders, "Content-Type": "application/json" };
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers });

type ApiKey = { key: string; name?: string; owner_id?: string | null; enabled?: boolean };

async function loadKeys(db: ReturnType<typeof admin>): Promise<ApiKey[]> {
  const { data } = await db.from("admin_settings").select("value").eq("key", "cd_api_keys").maybeSingle();
  if (!data?.value) return [];
  try {
    const parsed = JSON.parse(data.value);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

const slugify = (s: string) =>
  s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 70);

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  try {
    const db = admin();
    const url = new URL(req.url);
    // strip "/cd-api" prefix
    const path = url.pathname.replace(/^\/functions\/v1/, "").replace(/^\/cd-api/, "").replace(/\/+$/, "") || "/";
    const seg = path.split("/").filter(Boolean);

    if (path === "/" || path === "/ping") {
      return json({ ok: true, service: "curator-district-api", version: "1.0" });
    }

    const provided =
      req.headers.get("x-api-key") ||
      (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");

    const keys = await loadKeys(db);
    const match = keys.find((k) => k.enabled !== false && k.key && k.key === provided);
    if (!match) return json({ error: "Invalid or missing API key. Send it in the x-api-key header." }, 401);

    const ownerId = match.owner_id || null;
    const body = ["POST", "PATCH", "PUT"].includes(req.method)
      ? await req.json().catch(() => ({}))
      : {};

    const scoped = <T extends { eq: (c: string, v: any) => T }>(q: T) =>
      ownerId ? q.eq("owner_id", ownerId) : q;

    // ---- PRODUCTS ----
    if (seg[0] === "products") {
      const id = seg[1];

      if (req.method === "GET" && !id) {
        const limit = Math.min(Number(url.searchParams.get("limit") || 25), 100);
        const search = url.searchParams.get("search");
        const category = url.searchParams.get("category_id");
        let q = db
          .from("products")
          .select("id, title, slug, short_description, image_url, category_id, brand_id, owner_id, is_featured, is_hidden, created_at, platform_listings(price, original_price, affiliate_url, in_stock)")
          .order("created_at", { ascending: false })
          .limit(limit);
        if (search) q = q.ilike("title", `%${search}%`);
        if (category) q = q.eq("category_id", category);
        const { data, error } = await scoped(q as any);
        if (error) return json({ error: error.message }, 400);
        return json({ count: data?.length || 0, products: data });
      }

      if (req.method === "GET" && id) {
        const { data, error } = await db
          .from("products")
          .select("*, platform_listings(*)")
          .eq("id", id)
          .maybeSingle();
        if (error) return json({ error: error.message }, 400);
        if (!data) return json({ error: "Product not found" }, 404);
        return json({ product: data });
      }

      if (req.method === "POST" && !id) {
        const title = String(body.title || "").trim();
        if (!title) return json({ error: "title is required" }, 400);
        const insert = {
          title,
          slug: body.slug ? slugify(String(body.slug)) : `${slugify(title)}-${Date.now().toString(36)}`,
          short_description: body.short_description ?? null,
          full_description: body.full_description ?? null,
          image_url: body.image_url ?? null,
          image_urls: Array.isArray(body.image_urls) ? body.image_urls : null,
          category_id: body.category_id ?? null,
          brand_id: body.brand_id ?? null,
          tags: Array.isArray(body.tags) ? body.tags : null,
          is_featured: !!body.is_featured,
          owner_id: ownerId ?? body.owner_id ?? null,
        };
        const { data: product, error } = await db.from("products").insert(insert).select().single();
        if (error) return json({ error: error.message }, 400);

        if (body.price || body.affiliate_url) {
          let platformId = body.platform_id as string | undefined;
          if (!platformId) {
            const { data: p } = await db.from("platforms").select("id").eq("is_active", true).limit(1).maybeSingle();
            platformId = p?.id;
          }
          if (platformId) {
            await db.from("platform_listings").insert({
              product_id: product.id,
              platform_id: platformId,
              price: Number(body.price || 0),
              original_price: body.original_price ? Number(body.original_price) : null,
              affiliate_url: body.affiliate_url ?? null,
            });
          }
        }
        return json({ product }, 201);
      }

      if ((req.method === "PATCH" || req.method === "PUT") && id) {
        const patch: Record<string, unknown> = {};
        for (const f of ["title", "short_description", "full_description", "image_url", "image_urls", "category_id", "brand_id", "tags", "is_featured", "is_hidden", "expired_at"]) {
          if (f in body) patch[f] = (body as any)[f];
        }
        if (!Object.keys(patch).length) return json({ error: "No updatable fields supplied" }, 400);
        let q = db.from("products").update(patch).eq("id", id);
        if (ownerId) q = q.eq("owner_id", ownerId);
        const { data, error } = await q.select().maybeSingle();
        if (error) return json({ error: error.message }, 400);
        if (!data) return json({ error: "Product not found" }, 404);
        return json({ product: data });
      }

      if (req.method === "DELETE" && id) {
        let q = db.from("products").delete().eq("id", id);
        if (ownerId) q = q.eq("owner_id", ownerId);
        const { error } = await q;
        if (error) return json({ error: error.message }, 400);
        return json({ deleted: true, id });
      }
    }

    // ---- CATEGORIES / BRANDS ----
    if (seg[0] === "categories" && req.method === "GET") {
      const { data, error } = await db.from("categories").select("id, name, icon").order("name");
      if (error) return json({ error: error.message }, 400);
      return json({ categories: data });
    }

    if (seg[0] === "brands" && req.method === "GET") {
      const { data, error } = await db.from("brands").select("id, name, slug, logo_url").eq("is_active", true).order("name");
      if (error) return json({ error: error.message }, 400);
      return json({ brands: data });
    }

    // ---- ORDERS ----
    if (seg[0] === "orders" && req.method === "GET") {
      const limit = Math.min(Number(url.searchParams.get("limit") || 25), 100);
      let q = db
        .from("orders")
        .select("*, order_items(*)")
        .order("created_at", { ascending: false })
        .limit(limit);
      const status = url.searchParams.get("status");
      if (status) q = q.eq("status", status);
      if (ownerId) q = q.eq("owner_id", ownerId);
      const { data, error } = await q;
      if (error) return json({ error: error.message }, 400);
      return json({ count: data?.length || 0, orders: data });
    }

    // ---- SUBSCRIBERS ----
    if (seg[0] === "subscribers") {
      if (req.method === "GET") {
        const { data, error } = await db
          .from("email_subscribers")
          .select("id, email, is_active, created_at")
          .order("created_at", { ascending: false })
          .limit(200);
        if (error) return json({ error: error.message }, 400);
        return json({ subscribers: data });
      }
      if (req.method === "POST") {
        const email = String(body.email || "").trim().toLowerCase();
        if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return json({ error: "A valid email is required" }, 400);
        const { error } = await db.from("email_subscribers").insert({ email });
        if (error && !/duplicate/i.test(error.message)) return json({ error: error.message }, 400);
        return json({ subscribed: true, email });
      }
    }

    // ---- ANALYTICS ----
    if (seg[0] === "analytics" && req.method === "GET") {
      const days = Math.min(Number(url.searchParams.get("days") || 7), 90);
      const since = new Date(Date.now() - days * 864e5).toISOString();
      const { count: clicks } = await db
        .from("affiliate_clicks")
        .select("id", { count: "exact", head: true })
        .gte("clicked_at", since);
      const { count: views } = await db
        .from("page_views")
        .select("id", { count: "exact", head: true })
        .gte("created_at", since);
      const { count: products } = await db.from("products").select("id", { count: "exact", head: true });
      return json({ days, clicks: clicks || 0, page_views: views || 0, products: products || 0 });
    }

    return json({ error: `Unknown endpoint: ${req.method} ${path}` }, 404);
  } catch (e) {
    return json({ error: (e as Error)?.message || "Unexpected error" }, 500);
  }
});
