import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { z } from "npm:zod@3.23.8";
import { requireAdmin, serviceClient } from "../_shared/caller.ts";
import { buildVars, fillTemplate } from "./render.ts";
import { sendAdminMessage, senderStatus } from "../_shared/app-email.ts";

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });

const SendSchema = z.object({
  action: z.literal("send"),
  to: z.string().trim().email().max(320),
  name: z.string().trim().max(200).optional().nullable(),
  audience: z.enum(["user", "curator", "applicant", "subscriber", "custom", "test"]).default("custom"),
  template_id: z.string().uuid().optional().nullable(),
  subject: z.string().trim().min(1).max(200),
  heading: z.string().trim().max(200).optional().nullable(),
  body: z.string().trim().min(1).max(10000),
  button_label: z.string().trim().max(60).optional().nullable(),
  button_url: z.string().trim().url().startsWith("https://").max(2048).optional().nullable().or(z.literal("")),
  vars: z.record(z.string().max(300)).optional(),
});

const HOURLY_LIMIT = 50;
async function emailMap() {
  const db = serviceClient();
  const map = new Map<string, string>();
  for (let page = 1; page <= 10; page++) {
    const { data, error } = await db.auth.admin.listUsers({ page, perPage: 1000 });
    if (error) break;
    for (const u of data.users) if (u.email) map.set(u.id, u.email);
    if (data.users.length < 1000) break;
  }
  return map;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  const caller = await requireAdmin(req);
  if (caller instanceof Response) return caller;

  let payload: any;
  try { payload = await req.json(); } catch { return json({ error: "Invalid request" }, 400); }
  const db = serviceClient();

  try {
    if (payload?.action === "status") return json(await senderStatus(db));

    if (payload?.action === "recipients") {
      const emails = await emailMap();
      const [{ data: profiles }, { data: shops }, { data: apps }, { data: subs }] = await Promise.all([
        db.from("profiles").select("id, display_name").limit(5000),
        db.from("subadmin_profiles").select("user_id, display_name, shop_slug, is_active").limit(2000),
        db.from("curator_applications").select("id, full_name, email, desired_shop_name, status, stage, created_at").order("created_at", { ascending: false }).limit(2000),
        db.from("email_subscribers").select("email, is_active, created_at").eq("is_active", true).order("created_at", { ascending: false }).limit(5000),
      ]);
      const shopOwners = new Set((shops || []).map((s: any) => s.user_id));
      return json({
        users: (profiles || []).filter((p: any) => emails.has(p.id) && !shopOwners.has(p.id))
          .map((p: any) => ({ email: emails.get(p.id), name: p.display_name && !p.display_name.includes("@") ? p.display_name : null })),
        curators: (shops || []).filter((s: any) => emails.has(s.user_id))
          .map((s: any) => ({ email: emails.get(s.user_id), name: s.display_name, shop_name: s.display_name || s.shop_slug, shop_slug: s.shop_slug, active: s.is_active })),
        applicants: (apps || []).map((a: any) => ({ email: a.email, name: a.full_name, shop_name: a.desired_shop_name, status: a.status, stage: a.stage })),
        subscribers: (subs || []).map((s: any) => ({ email: s.email, name: null })),
      });
    }

    if (payload?.action === "send") {
      const parsed = SendSchema.safeParse(payload);
      if (!parsed.success) return json({ error: "Please check the email details.", fields: parsed.error.flatten().fieldErrors }, 400);
      const p = parsed.data;

      const since = new Date(Date.now() - 3600_000).toISOString();
      let countQ = db.from("admin_email_messages").select("id", { count: "exact", head: true }).neq("status", "draft").gte("created_at", since);
      if (caller.userId) countQ = countQ.eq("sent_by", caller.userId);
      const { count } = await countQ;
      if ((count || 0) >= HOURLY_LIMIT) return json({ error: `You can send up to ${HOURLY_LIMIT} personal emails an hour. Please try again later.` }, 429);

      const vars = buildVars(p.name, p.to, p.vars || {});
      const subject = fillTemplate(p.subject, vars).slice(0, 200);
      const heading = p.heading ? fillTemplate(p.heading, vars).slice(0, 200) : null;
      const { data: sig } = await db.from("admin_settings").select("value").eq("key", "email_signature").maybeSingle();
      const signature = (sig?.value || "").trim();
      const filled = fillTemplate(p.body, vars);
      const body = signature && !filled.includes(signature) ? `${filled}\n\n${signature}` : filled;
      const buttonUrl = p.button_url ? fillTemplate(p.button_url, vars) : null;

      const { data: msg, error: insErr } = await db.from("admin_email_messages").insert({
        template_id: p.template_id || null, audience: p.audience, recipient_email: p.to.toLowerCase(), recipient_name: p.name || null,
        subject, heading, body, button_label: p.button_label || null, button_url: buttonUrl, status: "queued", sent_by: caller.userId,
      }).select("id").single();
      if (insErr) throw insErr;

      const status = await senderStatus(db);
      if (!status.sender_ready) {
        await db.from("admin_email_messages").update({ status: "failed", error: "Email sending isn't switched on yet" }).eq("id", msg.id);
        return json({ error: "Email sending isn't switched on yet. Your email was saved in Sent history.", id: msg.id }, 409);
      }

      const failure = await sendAdminMessage(p.to, `admin-message-${msg.id}`, { subject, heading, body, buttonLabel: p.button_label || null, buttonUrl });
      if (failure) {
        await db.from("admin_email_messages").update({ status: "failed", error: failure }).eq("id", msg.id);
        return json({ error: failure, id: msg.id }, 502);
      }
      await db.from("admin_email_messages").update({ status: "sent", error: null }).eq("id", msg.id);
      return json({ ok: true, id: msg.id });
    }

    return json({ error: "Unknown action" }, 400);
  } catch (e) {
    console.error("admin-email error", e);
    return json({ error: "Something went wrong. Please try again." }, 500);
  }
});
