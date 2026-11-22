import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors';
import { createClient } from 'npm:@supabase/supabase-js@2';
import { enforceMaintenance } from '../_shared/maintenance.ts';
import { canSubmitPodOrder } from '../_shared/shop-pod.ts';
import { prodigiRequest, prodigiSettings, submitProdigiOrder, syncProdigiOrder } from '../_shared/prodigi.ts';
import { productOptions } from '../_shared/prodigi-rules.ts';

const SERVICE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const admin = createClient(Deno.env.get('SUPABASE_URL')!, SERVICE_KEY);

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status });

const identify = async (req: Request) => {
  const auth = req.headers.get('Authorization')?.replace('Bearer ', '').trim() ?? '';
  if (auth && auth === SERVICE_KEY) return { internal: true, userId: null as string | null, isAdmin: true };
  if (!auth) return { internal: false, userId: null, isAdmin: false };
  const { data } = await admin.auth.getUser(auth);
  const userId = data?.user?.id ?? null;
  if (!userId) return { internal: false, userId: null, isAdmin: false };
  const { data: isAdmin } = await admin.rpc('has_role', { _user_id: userId, _role: 'admin' });
  return { internal: false, userId, isAdmin: Boolean(isAdmin) };
};

const UUID = /^[0-9a-f-]{36}$/i;

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  const restricted = await enforceMaintenance(req);
  if (restricted) return restricted;

  try {
    const body = await req.json().catch(() => ({}));
    const action = String(body?.action ?? '');
    const who = await identify(req);

    // Check the saved key works (admins only).
    if (action === 'test') {
      if (!who.isAdmin) return json({ error: 'Admins only' }, 403);
      const s = await prodigiSettings(admin);
      if (!s.apiKey) return json({ error: 'Add your Prodigi API key first.' });
      await prodigiRequest(s, '/Orders?top=1');
      return json({ ok: true, environment: s.env });
    }

    // Look up a Prodigi SKU and list its options (frame colour, wrap, …) for the approved-items list.
    if (action === 'lookup_sku') {
      if (!who.isAdmin) return json({ error: 'Admins only' }, 403);
      const sku = String(body?.sku ?? '').trim();
      if (!/^[A-Za-z0-9][A-Za-z0-9._-]{1,79}$/.test(sku)) return json({ error: 'Enter a valid Prodigi SKU, e.g. GLOBAL-CFPM-16X20' }, 400);
      const result = await prodigiRequest(await prodigiSettings(admin), `/products/${encodeURIComponent(sku)}`);
      const product = result?.product;
      if (!product) return json({ error: 'SKU not found in Prodigi.' }, 404);
      return json({ ok: true, product: { sku: product.sku, title: product.description || product.sku }, items: productOptions(product) });
    }

    if (action === 'submit_order' || action === 'auto_submit' || action === 'sync') {
      const orderId = String(body?.order_id ?? '');
      if (!UUID.test(orderId)) return json({ error: 'Invalid order id' }, 400);
      const { data: order } = await admin.from('orders').select('owner_id,user_id,payment_method,payment_status,status').eq('id', orderId).maybeSingle();
      if (!order) return json({ error: 'Order not found' }, 404);

      if (action === 'sync') {
        if (!who.isAdmin && !(who.userId && order.owner_id === who.userId)) return json({ error: 'Not your order' }, 403);
        return json({ ok: true, ...(await syncProdigiOrder(admin, orderId)) });
      }

      if (!canSubmitPodOrder(who, order, action === 'auto_submit')) return json({ error: 'Order submission is not authorized or payment is pending' }, 403);
      if (action === 'auto_submit') {
        if (!who.internal) return json({ error: 'Internal fulfillment only' }, 403);
        const s = await prodigiSettings(admin);
        if (!s.apiKey || s.mode !== 'auto') return json({ ok: true, skipped: true });
        // Orders without Prodigi items are a normal no-op for the paid-order fan-out.
        const { data: items } = await admin.from('order_items').select('customization').eq('order_id', orderId);
        if (!(items ?? []).some((i: any) => i.customization?.pod === 'prodigi')) return json({ ok: true, skipped: true });
      } else if (!who.internal && !who.isAdmin) {
        if (!who.userId) return json({ error: 'Sign in required' }, 401);
        if (order.owner_id !== who.userId) return json({ error: 'Not your order' }, 403);
      }
      const result = await submitProdigiOrder(admin, orderId);
      return json(result.body, result.status);
    }

    return json({ error: 'Unknown action' }, 400);
  } catch (e) {
    console.error('Prodigi fulfill failed');
    return json({ error: e instanceof Error ? e.message : 'Unexpected error' }, 500);
  }
});
