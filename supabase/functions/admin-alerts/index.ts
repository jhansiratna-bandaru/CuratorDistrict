import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { z } from "npm:zod@3.23.8";
import { serviceClient } from "../_shared/caller.ts";
import { sendAdminMessage, senderStatus } from "../_shared/app-email.ts";
import { AlertEvent, buildDigest, parsePrefs, selectEvents } from "./digest.ts";

// Started only by database triggers with a one-use token; sends one summary email to the single saved alert address.
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });
const ADMIN_URL = `${Deno.env.get("SITE_URL") || "https://www.curatordistrict.com"}/admin`;

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  const body = z.object({ job_id: z.string().uuid() }).strict().safeParse(await req.json().catch(() => null));
  const token = z.string().uuid().safeParse(req.headers.get("x-alert-token"));
  if (!body.success || !token.success) return json({ error: "Unauthorized" }, 401);

  const db = serviceClient();
  const { data: claimed, error: claimErr } = await db.rpc("claim_admin_alerts", { _job_id: body.data.job_id, _token: token.data });
  if (claimErr || claimed !== true) return json({ error: "Unauthorized or expired" }, 401);

  // Give closely-timed events (e.g. several sign-ups) a moment to land in one email.
  await new Promise((r) => setTimeout(r, 3000));

  try {
    const { data: setting } = await db.from("admin_settings").select("value").eq("key", "email_alert_prefs").maybeSingle();
    const prefs = parsePrefs(setting?.value);
    if (!prefs) return json({ skipped: "no alert address" });
    if (!(await senderStatus(db)).sender_ready) return json({ skipped: "sending off" });

    const since = new Date(Date.now() - 2 * 864e5).toISOString();
    const [apps, orders, subs, failed, watchdog] = await Promise.all([
      prefs.new_application ? db.from("curator_applications").select("id, full_name, email, desired_shop_name, created_at").gte("created_at", since).limit(50) : { data: [] },
      prefs.new_order ? db.from("orders").select("id, order_number, customer_name, total, currency, updated_at").eq("payment_status", "paid").gte("updated_at", since).limit(50) : { data: [] },
      prefs.new_subscriber ? db.from("email_subscribers").select("id, email, created_at").gte("created_at", since).limit(50) : { data: [] },
      prefs.failed_email ? db.from("admin_email_messages").select("id, recipient_email, subject, created_at").eq("status", "failed").neq("audience", "alert").gte("created_at", since).limit(50) : { data: [] },
      prefs.deal_watchdog ? db.from("deal_watchdog_events").select("id, kind, previous_price, current_price, drop_percent, created_at, products(title)").gte("created_at", since).limit(50) : { data: [] },
    ]);
    const all: AlertEvent[] = [
      ...((apps.data || []) as any[]).map((a) => ({ key: `app:${a.id}`, kind: "new_application" as const, at: a.created_at, line: `${a.full_name} (${a.email}) applied${a.desired_shop_name ? ` for “${a.desired_shop_name}”` : ""}` })),
      ...((orders.data || []) as any[]).map((o) => ({ key: `order:${o.id}`, kind: "new_order" as const, at: o.updated_at, line: `Order ${o.order_number} from ${o.customer_name} — ${o.currency} ${Number(o.total).toFixed(2)}` })),
      ...((subs.data || []) as any[]).map((s) => ({ key: `sub:${s.id}`, kind: "new_subscriber" as const, at: s.created_at, line: `${s.email} subscribed to deal alerts` })),
      ...((failed.data || []) as any[]).map((m) => ({ key: `mail:${m.id}`, kind: "failed_email" as const, at: m.created_at, line: `“${m.subject}” to ${m.recipient_email} was not sent` })),
      ...((watchdog.data || []) as any[]).map((d) => ({
        key: `deal:${d.id}`, kind: "deal_watchdog" as const, at: d.created_at,
        line: d.kind === "price_drop"
          ? `${d.products?.title || "Amazon product"} dropped ${Number(d.drop_percent || 0).toFixed(1)}% (${Number(d.previous_price).toFixed(2)} → ${Number(d.current_price).toFixed(2)})`
          : `${d.products?.title || "Amazon product"} is ${d.kind === "out_of_stock" ? "out of stock" : "back in stock"}`,
      })),
    ];
    const candidates = selectEvents(all, prefs);
    if (!candidates.length) return json({ sent: 0 });

    const { data: fresh, error: logErr } = await db.rpc("claim_admin_alert_events", { _keys: candidates.map((e) => e.key) });
    if (logErr) throw logErr;
    const freshKeys = new Set(((fresh || []) as unknown[]).map((k) => (typeof k === "string" ? k : (k as any).claim_admin_alert_events)));
    const events = candidates.filter((e) => freshKeys.has(e.key));
    if (!events.length) return json({ sent: 0 });

    const digest = buildDigest(events);
    const { data: msg, error: insErr } = await db.from("admin_email_messages").insert({
      audience: "alert", recipient_email: prefs.recipient.toLowerCase(), recipient_name: null,
      subject: digest.subject, heading: digest.heading, body: digest.body, button_label: "Open admin", button_url: ADMIN_URL, status: "queued", sent_by: null,
    }).select("id").single();
    if (insErr) throw insErr;

    const failure = await sendAdminMessage(prefs.recipient, `admin-alert-${msg.id}`, {
      subject: digest.subject, heading: digest.heading, body: digest.body, buttonLabel: "Open admin", buttonUrl: ADMIN_URL,
    });
    await db.from("admin_email_messages").update({ status: failure ? "failed" : "sent", error: failure }).eq("id", msg.id);
    return json({ sent: failure ? 0 : events.length });
  } catch (e) {
    console.error("admin-alerts error", e);
    return json({ error: "Alert failed" }, 500);
  }
});
