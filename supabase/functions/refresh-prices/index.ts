// Periodic price refresh for all active products' Amazon listings.
//
// Triggered by:
//   - Hourly pg_cron job (uses SERVICE_ROLE bearer)
//   - Admin manual "Refresh Now" button (uses admin JWT)
//
// Behavior:
//   - Reads admin_settings.price_refresh_schedule: off|twice_daily|daily|weekly
//   - Reads admin_settings.price_refresh_last_run (ISO string)
//   - When invoked by cron, only proceeds if enough time has elapsed since last run.
//   - Manual invocation always runs.
//   - For each non-hidden product's Amazon-like listing, re-scrape the affiliate URL
//     via fetch-product-details. Update price + price_fetched_at when found.
//     Mark product is_hidden = true when the page indicates the deal is gone
//     (no price returned).

import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const json = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });

const SCHEDULE_HOURS: Record<string, number> = {
  twice_daily: 12,
  daily: 24,
  weekly: 24 * 7,
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
  const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const supabase = createClient(SUPABASE_URL, SERVICE_KEY);

  // Auth: allow either an admin JWT (manual), the service-role bearer (internal),
  // or a matching x-cron-secret header (pg_cron job).
  const auth = req.headers.get("Authorization") || "";
  const token = auth.replace(/^Bearer\s+/i, "");
  const cronSecretHeader = req.headers.get("x-cron-secret") || "";

  let isAuthorized = false;
  let isManual = false;

  if (token && token === SERVICE_KEY) {
    isAuthorized = true;
  } else if (cronSecretHeader) {
    const { data: row } = await supabase
      .from("admin_settings").select("value").eq("key", "cron_secret").maybeSingle();
    if (row?.value && row.value === cronSecretHeader) isAuthorized = true;
  } else if (token) {
    const { data: { user } } = await supabase.auth.getUser(token);
    if (user) {
      const { data: ok } = await supabase.rpc("has_role", { _user_id: user.id, _role: "admin" });
      if (ok) { isAuthorized = true; isManual = true; }
    }
  }
  if (!isAuthorized) return json({ error: "Unauthorized" }, 401);


  const body = await req.json().catch(() => ({} as any));
  const force = !!body.force || isManual;

  // Read schedule + last run
  const { data: cfgRows } = await supabase
    .from("admin_settings")
    .select("key, value")
    .in("key", [
      "price_refresh_schedule",
      "price_refresh_last_run",
      "expiry_mode",
      "expiry_min_discount",
      "expiry_recheck_hours",
      "expiry_auto_restore",
    ]);

  const cfg: Record<string, string> = {};
  (cfgRows || []).forEach((r: any) => { cfg[r.key] = r.value; });
  const schedule = (cfg.price_refresh_schedule || "off").toLowerCase();
  const lastRunIso = cfg.price_refresh_last_run || "";

  // Expiry configuration (admin-configurable)
  const expiryMode = (cfg.expiry_mode || "no_discount").toLowerCase(); // no_discount | out_of_stock
  const minDiscountPct = Number(cfg.expiry_min_discount ?? 1) || 0;
  const recheckHours = cfg.expiry_recheck_hours === undefined ? 24 : Number(cfg.expiry_recheck_hours);
  const autoRestore = (cfg.expiry_auto_restore || "true") !== "false";

  if (!force) {
    if (schedule === "off") {
      return json({ success: true, skipped: true, reason: "schedule off" });
    }
    const requiredHours = SCHEDULE_HOURS[schedule];
    if (!requiredHours) {
      return json({ success: true, skipped: true, reason: "unknown schedule" });
    }
    if (lastRunIso) {
      const elapsedMs = Date.now() - new Date(lastRunIso).getTime();
      if (elapsedMs < requiredHours * 3600 * 1000 - 5 * 60 * 1000) {
        return json({ success: true, skipped: true, reason: "too soon", elapsedMs });
      }
    }
  }

  // Load active products and their listings
  const limit: number = Number(body.limit) || 0;
  const skipRecentHours: number = Number(body.skip_recent_hours) || 0;
  const singleProductId: string = typeof body.product_id === "string" ? body.product_id : "";

  const includeExpired = !!body.include_expired;
  const recheckCutoffIso =
    recheckHours > 0 ? new Date(Date.now() - recheckHours * 3600 * 1000).toISOString() : "";

  let q = supabase
    .from("products")
    .select("id, is_hidden, expired_at, updated_at, platform_listings(id, affiliate_url, price, original_price, price_fetched_at)")
    .order("updated_at", { ascending: true });
  if (singleProductId) {
    q = q.eq("id", singleProductId);
  } else if (includeExpired) {
    // manual re-check of everything (live + expired, regardless of expiry window)
  } else if (recheckCutoffIso) {
    // Live products + expired products whose "expired for" window has elapsed
    q = q.or(`is_hidden.eq.false,expired_at.lt.${recheckCutoffIso},and(is_hidden.eq.true,expired_at.is.null)`);
  } else {
    q = q.eq("is_hidden", false);
  }

  if (limit > 0) q = q.limit(limit);
  const { data: productsRaw, error: prodErr } = await q;
  if (prodErr) return json({ error: prodErr.message }, 500);

  const cutoff = skipRecentHours > 0 ? Date.now() - skipRecentHours * 3600 * 1000 : 0;
  const products = (productsRaw || []).filter((p: any) => {
    if (!cutoff) return true;
    const listings = p.platform_listings || [];
    if (!listings.length) return true;
    return listings.some((l: any) => !l.price_fetched_at || new Date(l.price_fetched_at).getTime() < cutoff);
  });

  let updated = 0;
  let expired = 0;
  let restored = 0;
  let errors = 0;
  let processed = 0;
  const startMs = Date.now();
  const maxMs = 130 * 1000; // stop before edge timeout

  for (const p of products || []) {
    if (Date.now() - startMs > maxMs) break;
    processed++;
    const listings = (p as any).platform_listings || [];
    let allDead = listings.length > 0;

    for (const l of listings) {
      const url: string = l.affiliate_url || "";
      if (!url || !/^https?:\/\//i.test(url)) { allDead = false; continue; }

      try {
        const resp = await fetch(`${SUPABASE_URL}/functions/v1/fetch-product-details`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${SERVICE_KEY}`,
          },
          body: JSON.stringify({ url }),
        });
        const data = await resp.json().catch(() => ({}));
        const price = data?.product?.price;
        const original = data?.product?.original_price;

        if (typeof price === "number" && price > 0) {
          // Keep the known list/MRP price when the scrape doesn't return one —
          // never fall back to the current price (that wipes the discount).
          const knownOriginal = Number(l.original_price) || 0;
          const newOriginal =
            typeof original === "number" && original > price
              ? original
              : knownOriginal > price
                ? knownOriginal
                : 0;
          const discountPct = newOriginal > price ? ((newOriginal - price) / newOriginal) * 100 : 0;

          const hasDiscount =
            expiryMode === "out_of_stock" ? true : discountPct >= minDiscountPct;
          if (!hasDiscount) {
            // Price is live but no discount → expire the deal without falsely reporting a stockout.
            await supabase
              .from("platform_listings")
              .update({
                price,
                original_price: newOriginal > price ? newOriginal : null,
                price_fetched_at: new Date().toISOString(),
                in_stock: true,
              } as any)
              .eq("id", l.id);
            updated++;
          } else {
            allDead = false;
            await supabase
              .from("platform_listings")
              .update({
                price,
                original_price: newOriginal > price ? newOriginal : null,
                price_fetched_at: new Date().toISOString(),
                in_stock: true,
              } as any)
              .eq("id", l.id);
            updated++;
          }

        } else {
          // No price returned. Only treat that as "gone" when the scrape itself
          // clearly succeeded — a failed/blocked fetch must never expire a product.
          const scrapeOk = resp.ok && !!data && !data.error;
          const explicitlyUnavailable =
            scrapeOk &&
            (data?.product?.in_stock === false ||
              data?.available === false ||
              !!data?.product); // page parsed, but no price found

          if (!explicitlyUnavailable) {
            allDead = false; // inconclusive → keep the product live
            await supabase
              .from("platform_listings")
              .update({ price_fetched_at: new Date().toISOString() } as any)
              .eq("id", l.id);
          } else {
            await supabase
              .from("platform_listings")
              .update({ in_stock: false, price_fetched_at: new Date().toISOString() } as any)
              .eq("id", l.id);
          }
        }
      } catch (e) {
        errors++;
        allDead = false; // don't expire on transient errors
        console.error("[refresh-prices] error", url, e);
      }

      // Gentle pace to avoid Firecrawl rate spikes
      await new Promise((r) => setTimeout(r, 400));
    }

    if (allDead) {
      if (!(p as any).is_hidden) {
        await supabase
          .from("products")
          .update({ is_hidden: true, expired_at: new Date().toISOString() } as any)
          .eq("id", p.id);
        expired++;
      }
    } else if ((p as any).is_hidden && (autoRestore || singleProductId)) {
      // A valid deal was found again -> bring the product back
      await supabase
        .from("products")
        .update({ is_hidden: false, expired_at: null } as any)
        .eq("id", p.id);
      restored++;
    }
    // touch updated_at so next batch progresses
    await supabase.from("products").update({ updated_at: new Date().toISOString() } as any).eq("id", p.id);
  }

  // Stamp last_run
  await supabase
    .from("admin_settings")
    .upsert({ key: "price_refresh_last_run", value: new Date().toISOString() }, { onConflict: "key" });

  return json({ success: true, total: (products || []).length, processed, updated, expired, restored, errors });
});
