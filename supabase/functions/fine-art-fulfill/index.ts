// Prodigi + Pictorem fulfillment: admin-only connection tests and paid-order submission.
import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors';
import { createClient } from 'npm:@supabase/supabase-js@2';
import { z } from 'npm:zod@3';

const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
const Body = z.object({ provider: z.enum(['prodigi', 'pictorem']), action: z.enum(['test', 'submit_order']), order_id: z.string().uuid().optional() });

async function cfg(p: string) {
  const keys = [`${p}_api_key`, `${p}_environment`, `${p}_shipping_method`];
  const { data } = await admin.from('admin_settings').select('key,value').in('key', keys);
  const g = (k: string) => (data ?? []).find((r: any) => r.key === k)?.value ?? '';
  return { key: g(`${p}_api_key`), env: g(`${p}_environment`) || 'sandbox', ship: g(`${p}_shipping_method`) || 'Standard' };
}
async function call(p: string, c: any, path: string, init: RequestInit = {}) {
  const base = p === 'prodigi'
    ? (c.env === 'live' ? 'https://api.prodigi.com/v4.0' : 'https://api.sandbox.prodigi.com/v4.0')
    : 'https://www.pictorem.com/artflow/0.1';
  const headers: Record<string, string> = p === 'prodigi'
    ? { 'X-API-Key': c.key, 'Content-Type': 'application/json' }
    : { artFlowKey: c.key, 'Content-Type': 'application/x-www-form-urlencoded' };
  const r = await fetch(base + path, { ...init, headers, signal: AbortSignal.timeout(20000) });
  const t = await r.text(); let b: any = null; try { b = JSON.parse(t); } catch { b = null; }
  if (!r.ok || (p === 'pictorem' && b && b.status === false)) {
    console.error('fine-art provider failed', p, r.status);
    throw new Error(`${p === 'prodigi' ? 'Prodigi' : 'Pictorem'} returned ${r.status}. Check the API key, environment and product codes.`);
  }
  return b;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  try {
    const token = req.headers.get('Authorization')?.replace('Bearer ', '') ?? '';
    const { data: u } = await admin.auth.getUser(token);
    if (!u?.user) return json({ error: 'Sign in required' }, 401);
    const { data: isAdmin } = await admin.rpc('has_role', { _user_id: u.user.id, _role: 'admin' });
    if (!isAdmin) return json({ error: 'Admins only' }, 403);
    const parsed = Body.safeParse(await req.json());
    if (!parsed.success) return json({ error: 'Invalid request' }, 400);
    const { provider: p, action, order_id } = parsed.data;
    const c = await cfg(p);
    if (!c.key) return json({ error: 'Add the API key first' }, 400);

    if (action === 'test') {
      if (p === 'prodigi') await call(p, c, '/Orders?top=1');
      else await call(p, c, '/validatepreorder', { method: 'POST', body: new URLSearchParams({ preordercode: '1|canvas|stretched|horizontal|16|12|semigloss|mirrorimage|c15|none|none' }) });
      return json({ ok: true });
    }

    if (!order_id) return json({ error: 'Order required' }, 400);
    const { data: o } = await admin.from('orders').select('*, order_items(*)').eq('id', order_id).maybeSingle();
    if (!o) return json({ error: 'Order not found' }, 404);
    if (o.payment_status !== 'paid' || o.payment_method !== 'online' || o.status === 'cancelled') return json({ error: 'Only paid online orders can be sent' }, 403);
    if (String(o.notes || '').includes(`[${p}:`)) return json({ error: 'This order was already sent to this partner' }, 409);
    const ids = (o.order_items ?? []).map((i: any) => i.product_id).filter(Boolean);
    const { data: prods } = await admin.from('products').select('id,pod_provider,pod_external_variant_id,pod_design_url,image_url').in('id', ids);
    const lines = (o.order_items ?? []).map((i: any) => ({ i, pr: (prods ?? []).find((x: any) => x.id === i.product_id) }))
      .filter((l: any) => l.pr?.pod_provider === p);
    if (!lines.length) return json({ error: `No ${p} products in this order` }, 400);
    for (const l of lines) if (!l.pr.pod_external_variant_id) return json({ error: `A product is missing its ${p} product code` }, 400);
    const art = (l: any) => l.i.customization?.design_url || l.pr.pod_design_url || l.pr.image_url;
    let externalId = '';
    if (p === 'prodigi') {
      const r = await call(p, c, '/Orders', { method: 'POST', body: JSON.stringify({
        merchantReference: o.order_number, shippingMethod: c.ship, idempotencyKey: o.id,
        recipient: { name: o.customer_name, email: o.customer_email || undefined, phoneNumber: o.customer_phone || undefined,
          address: { line1: o.address_line1, line2: o.address_line2 || undefined, postalOrZipCode: o.postal_code, countryCode: String(o.country).slice(0, 2).toUpperCase(), townOrCity: o.city, stateOrCounty: o.state || undefined } },
        items: lines.map((l: any) => ({ sku: l.pr.pod_external_variant_id, copies: l.i.quantity, sizing: 'fillPrintArea', assets: [{ printArea: 'default', url: art(l) }] })),
      }) });
      externalId = r?.order?.id ?? '';
    } else {
      const r = await call(p, c, '/sendorder', { method: 'POST', body: new URLSearchParams({ orderdata: JSON.stringify({
        orderid: o.order_number, deliveryinfo: { firstname: o.customer_name, lastname: '', address1: o.address_line1, address2: o.address_line2 || '', city: o.city, province: o.state || '', country: o.country, cp: o.postal_code, phone: o.customer_phone, email: o.customer_email || '' },
        shippingmethod: c.ship.toLowerCase(),
        orderitems: lines.map((l: any) => ({ preordercode: l.pr.pod_external_variant_id, fileurl: art(l), qty: l.i.quantity })),
      }) }) });
      externalId = String(r?.orderid ?? r?.worksheet?.orderid ?? 'sent');
    }
    await admin.from('orders').update({ status: 'processing', notes: `${o.notes ? o.notes + '\n' : ''}[${p}:${externalId}]` }).eq('id', o.id);
    await admin.from('admin_audit_log').insert({ actor_id: u.user.id, action: `${p}_order_sent`, target: o.order_number, details: { external_id: externalId } });
    return json({ ok: true, external_id: externalId });
  } catch (e) { return json({ error: (e as Error).message }, 500); }
});
