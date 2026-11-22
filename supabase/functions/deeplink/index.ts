// Curator District — Deeplink shortener.
// POST (with user bearer token): { url } -> { short_url, target_url, tag }
// GET  ?c=<code> -> 302 redirect to the affiliate target (counts a click)

import { createClient } from "https://esm.sh/@supabase/supabase-js@2.57.4";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const PUBLIC_SITE = "https://www.curatordistrict.com";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

const ASIN_RE = /(?:\/dp\/|\/gp\/product\/|\/product\/|[?&]asin=)([A-Z0-9]{10})/i;

const STOP = new Set(["the","and","for","with","from","your","that","this","new","pack","of","in","to","a","an","by"]);

function slugify(input: string) {
  return (input || "")
    .normalize("NFKD")
    .replace(/[^\w\s-]/g, " ")
    .toLowerCase()
    .split(/[\s_-]+/)
    .filter((w) => w && !STOP.has(w))
    .slice(0, 6)
    .join("-")
    .slice(0, 60)
    .replace(/^-+|-+$/g, "");
}

/** Best-effort readable slug from an Amazon URL: /Some-Product-Name/dp/ASIN */
function slugFromUrl(rawUrl: string) {
  try {
    const u = new URL(rawUrl);
    const parts = u.pathname.split("/").filter(Boolean);
    const namePart = parts.find((p) => /[a-z]/i.test(p) && p.length > 4 && !/^(dp|gp|product|ref.*)$/i.test(p) && !/^[A-Z0-9]{10}$/.test(p));
    return slugify(namePart?.replace(/-/g, " ") || "");
  } catch {
    return "";
  }
}

function randomSuffix(n = 4) {
  const chars = "abcdefghijkmnpqrstuvwxyz23456789";
  let out = "";
  const buf = new Uint8Array(n);
  crypto.getRandomValues(buf);
  for (const b of buf) out += chars[b % chars.length];
  return out;
}

function makeCode() {
  return randomSuffix(7);
}

/** Turn a desired slug into a free code, appending -2, -3 … then a random suffix. */
async function uniqueCode(admin: any, base: string) {
  const seed = base || makeCode();
  const candidates = [seed, `${seed}-2`, `${seed}-3`, `${seed}-${randomSuffix(3)}`, `${seed}-${randomSuffix(4)}`];
  for (const c of candidates) {
    const { data } = await admin.from("deep_links").select("id").eq("code", c).maybeSingle();
    if (!data) return c;
  }
  return `${seed}-${randomSuffix(6)}`;
}


const AMAZON_HOST_RE = /(^|\.)amazon\.(com|ca|co\.uk|de|fr|it|es|in|co\.jp|com\.au|com\.br|com\.mx|nl|se|pl|sg|ae|sa|com\.tr|eg|com\.be)$/i;
const SHORT_HOSTS = new Set(["amzn.to", "a.co", "amzn.eu", "amzn.in", "amzn.asia"]);

function hostOf(raw: string) {
  try { return new URL(raw).hostname.toLowerCase(); } catch { return ""; }
}
function isAmazonUrl(raw: string) {
  try {
    const u = new URL(raw);
    return (u.protocol === "https:" || u.protocol === "http:") && AMAZON_HOST_RE.test(u.hostname);
  } catch { return false; }
}

async function resolveShortAmazon(url: string) {
  if (!SHORT_HOSTS.has(hostOf(url))) return url;
  try {
    const res = await fetch(url, { redirect: "follow" });
    return res.url || url;
  } catch {
    return url;
  }
}

function buildTarget(rawUrl: string, tag: string, allowNonAmazon = false) {
  let u: URL;
  try {
    u = new URL(rawUrl);
  } catch {
    throw new Error("That doesn't look like a valid link.");
  }
  if (u.protocol !== "https:" && u.protocol !== "http:") throw new Error("That doesn't look like a valid link.");
  if (!AMAZON_HOST_RE.test(u.hostname)) {
    // Only store links saved on a catalogue product may point elsewhere.
    if (!allowNonAmazon) throw new Error("Only Amazon product links can be converted.");
    return u.toString();
  }
  const asin = rawUrl.match(ASIN_RE)?.[1];
  const clean = new URL(`${u.protocol}//${u.hostname}${asin ? `/dp/${asin.toUpperCase()}` : u.pathname}`);
  if (tag) clean.searchParams.set("tag", tag);
  clean.searchParams.set("linkCode", "ll1");
  return clean.toString();
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: cors });

  const admin = createClient(SUPABASE_URL, SERVICE_KEY);
  const url = new URL(req.url);

  // ---- redirect ----
  if (req.method === "GET") {
    const code = url.searchParams.get("c") || url.pathname.split("/").filter(Boolean).pop() || "";
    if (!code || code === "deeplink") return json({ ok: true, service: "curator-district-deeplink" });
    const { data } = await admin.from("deep_links").select("id,target_url,clicks").eq("code", code).maybeSingle();
    if (!data) return Response.redirect(PUBLIC_SITE, 302);
    // Only redirect to Amazon or to a store link saved on a catalogue product.
    if (!isAmazonUrl(data.target_url)) {
      const { data: listing } = await admin.from("platform_listings").select("id").eq("affiliate_url", data.target_url).limit(1).maybeSingle();
      if (!listing) return Response.redirect(PUBLIC_SITE, 302);
    }
    admin.from("deep_links").update({ clicks: (data.clicks || 0) + 1 }).eq("id", data.id).then(() => {});
    return new Response(null, { status: 302, headers: { Location: data.target_url, "Cache-Control": "no-store" } });
  }

  // ---- create ----
  try {
    const body = await req.json().catch(() => ({}));

    const authHeader = req.headers.get("Authorization") || "";
    const token = authHeader.replace("Bearer ", "");
    const { data: userData } = await admin.auth.getUser(token);
    const user = userData?.user || null;

    let inputUrl = String(body.url || "").trim();
    let title = String(body.title || "").trim();
    let ownerId: string | null = user?.id || null;
    const productId = String(body.product_id || "").trim();

    // Public path: build a deeplink for a catalogue product (used by the share popup)
    if (productId) {
      const { data: product } = await admin
        .from("products")
        .select("id,title,slug,owner_id,platform_listings(affiliate_url)")
        .eq("id", productId)
        .maybeSingle();
      if (!product) return json({ error: "Product not found." }, 404);
      const listingUrl =
        (product as any).platform_listings?.find((l: any) => l?.affiliate_url)?.affiliate_url || "";
      if (!inputUrl) inputUrl = listingUrl;
      if (!inputUrl) return json({ error: "No store link for this product." }, 400);
      title = title || (product as any).slug || (product as any).title || "";
      ownerId = (product as any).owner_id || ownerId;
    }

    if (!inputUrl) return json({ error: "Paste a product link first." }, 400);
    if (!productId && !user) return json({ error: "Please sign in first." }, 401);

    // affiliate tag: explicit override -> curator profile -> global admin setting
    let tag = String(body.tag || "").trim();
    if (!tag && ownerId) {
      const { data: prof } = await admin
        .from("subadmin_profiles")
        .select("amazon_tag")
        .eq("user_id", ownerId)
        .maybeSingle();
      tag = prof?.amazon_tag || "";
    }
    if (!tag) {
      const { data: setting } = await admin
        .from("admin_settings")
        .select("value")
        .eq("key", "amazon_associate_tag")
        .maybeSingle();
      const v: any = setting?.value;
      tag = (typeof v === "string" ? v : v?.tag || v?.associate_tag || "") || "";
    }

    const resolved = await resolveShortAmazon(inputUrl);
    // A product's own saved store link may be non-Amazon; caller-pasted links must be Amazon.
    let productListingUrls: string[] = [];
    if (productId) {
      const { data: rows } = await admin.from("platform_listings").select("affiliate_url").eq("product_id", productId);
      productListingUrls = (rows ?? []).map((r: any) => r.affiliate_url).filter(Boolean);
    }
    const target = buildTarget(resolved, tag, productListingUrls.includes(inputUrl));

    // reuse an existing link for the same target + owner
    let existingQuery = admin.from("deep_links").select("code").eq("target_url", target);
    existingQuery = ownerId ? existingQuery.eq("owner_id", ownerId) : existingQuery.is("owner_id", null);
    const { data: existing } = await existingQuery.maybeSingle();

    let code = existing?.code as string | undefined;
    if (!code) {
      const base = slugify(title) || slugFromUrl(resolved) || slugify(target.match(ASIN_RE)?.[1] || "") || makeCode();
      for (let i = 0; i < 5 && !code; i++) {
        const candidate = await uniqueCode(admin, base);
        const { error } = await admin.from("deep_links").insert({
          code: candidate,
          owner_id: ownerId,
          source_url: inputUrl,
          target_url: target,
          amazon_tag: tag || null,
          title: title || null,
        });
        if (!error) code = candidate;
        else if (!String(error.message).includes("duplicate")) return json({ error: error.message }, 400);
      }
    }
    if (!code) return json({ error: "Could not create a link, try again." }, 500);

    return json({ short_url: `${PUBLIC_SITE}/l/${code}`, code, target_url: target, tag });

  } catch (e) {
    return json({ error: e instanceof Error ? e.message : "Unexpected error" }, 400);
  }
});
