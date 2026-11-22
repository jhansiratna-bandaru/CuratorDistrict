import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors';
import { createClient } from 'npm:@supabase/supabase-js@2';
import { enforceMaintenance } from '../_shared/maintenance.ts';
import { canBrowsePodCatalogue } from '../_shared/pod-catalogue-access.ts';
import { resolveOrderPodSettings, submitImportedPodOrder, canSubmitPodOrder } from '../_shared/shop-pod.ts';

const API = 'https://api.printful.com';
const SERVICE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const admin = createClient(Deno.env.get('SUPABASE_URL')!, SERVICE_KEY);

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status });

const settings = async () => {
  const { data } = await admin
    .from('admin_settings')
    .select('key, value')
    .in('key', ['printful_api_token', 'printful_store_id', 'printful_fulfillment_mode']);
  const get = (k: string) => (data ?? []).find((r: any) => r.key === k)?.value ?? '';
  return { token: get('printful_api_token'), storeId: get('printful_store_id'), mode: get('printful_fulfillment_mode') || 'draft' };
};

const printful = async (token: string, storeId: string, path: string, init: RequestInit = {}) => {
  const headers: Record<string, string> = { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' };
  if (storeId) headers['X-PF-Store-Id'] = storeId;
  const res = await fetch(`${API}${path}`, { ...init, headers });
  const text = await res.text();
  let body: any = null;
  try { body = text ? JSON.parse(text) : null; } catch { body = { raw: text }; }
  if (!res.ok) throw new Error(body?.error?.message || body?.result || `Printful request failed (${res.status})`);
  return body?.result ?? body;
};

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

const submitOrder = async (orderId: string, force: boolean) => {
  const imported = await submitImportedPodOrder(admin, orderId, 'printful', force, settings);
  if (imported) return json(imported);
  const { token, storeId, mode } = await settings();
  if (!token) return json({ error: 'Printful is not connected yet. Add the token in Admin → Print on Demand.' }, 400);

  const { data: order } = await admin.from('orders').select('*, order_items(*)').eq('id', orderId).maybeSingle();
  if (!order) return json({ error: 'Order not found' }, 404);
  const o: any = order;
  if (o.printful_order_id) return json({ ok: true, already: true, printful_order_id: o.printful_order_id });

  const items = (o.order_items ?? []) as any[];
  const ids = items.map((i) => i.product_id).filter(Boolean);
  const { data: products } = await admin
    .from('products')
    .select('id, title, pod_provider, printful_variant_id, pod_design_url')
    .in('id', ids.length ? ids : ['00000000-0000-0000-0000-000000000000']);
  const byId = new Map((products ?? []).map((p: any) => [p.id, p]));

  const lineItems: any[] = [];
  for (const item of items) {
    const p: any = byId.get(item.product_id);
    if (p?.pod_provider !== 'printful') continue;
    if (!p.printful_variant_id) return json({ error: `"${p.title}" has no Printful variant.` }, 400);
    const art = item.customization?.artwork_url || p.pod_design_url;
    if (!art) return json({ error: `"${p.title}" has no design to print.` }, 400);
    lineItems.push({
      variant_id: Number(p.printful_variant_id),
      quantity: Number(item.quantity) || 1,
      name: p.title,
      files: [{ url: art }],
    });
  }
  if (!lineItems.length) return json({ error: 'No Printful items in this order.' }, 400);

  const confirm = force || mode === 'auto';
  const created = await printful(token, storeId, `/orders?confirm=${confirm ? 'true' : 'false'}`, {
    method: 'POST',
    body: JSON.stringify({
      external_id: String(o.order_number).replace(/[^A-Za-z0-9_-]/g, '').slice(0, 32),
      recipient: {
        name: o.customer_name || 'Customer',
        address1: o.address_line1,
        address2: o.address_line2 || '',
        city: o.city,
        state_name: o.state || '',
        country_code: (o.country || 'IN').slice(0, 2).toUpperCase(),
        zip: o.postal_code,
        email: o.customer_email || undefined,
        phone: o.customer_phone || undefined,
      },
      items: lineItems,
    }),
  });

  const pfId = created?.id ? String(created.id) : null;
  const status = confirm ? 'in_production' : 'draft';
  await admin.from('orders').update({ printful_order_id: pfId, printful_status: status }).eq('id', orderId);
  return json({ ok: true, printful_order_id: pfId, printful_status: status });
};

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  const restricted = await enforceMaintenance(req);
  if (restricted) return restricted;

  try {
    const body = await req.json().catch(() => ({}));
    const action = String(body?.action ?? '');
    const who = await identify(req);
    if (action === 'submit_order' || action === 'auto_submit') {
      const id = typeof body?.order_id === 'string' ? body.order_id : '';
      if (!/^[0-9a-f-]{36}$/i.test(id)) return json({ error: 'Invalid order id' }, 400);
      const { data: order } = await admin.from('orders').select('owner_id,user_id,payment_method,payment_status,status').eq('id',id).maybeSingle();
      if (!order || !canSubmitPodOrder(who,order,action === 'auto_submit')) return json({ error: 'Order submission is not authorized or payment is pending' },403);
    }

    if (action === 'test') {
      if (!who.isAdmin) return json({ error: 'Admins only' }, 403);
      const { token } = await settings();
      if (!token) return json({ error: 'Add your Printful token first.' });
      const stores = await printful(token, '', '/stores');
      return json({ ok: true, stores: (stores ?? []).map((s: any) => ({ id: s.id, name: s.name, type: s.type })) });
    }

    if (action === 'catalog' || action === 'variants') {
      const { data: shop } = who.userId ? await admin.from('subadmin_profiles').select('is_active, is_customizable, pod_catalogue_mode').eq('user_id', who.userId).maybeSingle() : { data: null };
      const { data: isSubadmin } = who.userId ? await admin.rpc('has_role', { _user_id: who.userId, _role: 'subadmin' }) : { data: false };
      if (!canBrowsePodCatalogue(who.isAdmin, Boolean(isSubadmin), shop)) return json({ error: 'Your shop uses the admin-approved catalogue.' }, 403);
      const { token, storeId } = await settings();
      if (!token) return json({ error: 'Add your Printful token first.' }, 400);
      if (action === 'catalog') {
        const list = await printful(token, storeId, '/products');
        return json({ ok: true, items: (list ?? []).map((p: any) => ({ id: p.id, title: p.title, brand: p.brand, image: p.image })) });
      }
      const pid = Number(body?.product_id);
      if (!Number.isSafeInteger(pid) || pid <= 0) return json({ error: 'Valid product_id required' }, 400);
      const r = await printful(token, storeId, `/products/${pid}`);
      return json({ ok: true, items: (r?.variants ?? []).map((v: any) => ({ id: v.id, title: v.name, price: v.price })) });
    }

    if (action === 'submit_order' || action === 'auto_submit') {
      const orderId = String(body?.order_id ?? '');
      if (!/^[0-9a-f-]{36}$/i.test(orderId)) return json({ error: 'Invalid order id' }, 400);
      if (action === 'auto_submit') {
        const { mode, token } = await resolveOrderPodSettings(admin, orderId, 'printful', settings);
        if (!token || mode !== 'auto') return json({ ok: true, skipped: true });
        return await submitOrder(orderId, false);
      }
      if (!who.internal && !who.isAdmin) {
        if (!who.userId) return json({ error: 'Sign in required' }, 401);
        const { data: owned } = await admin.from('orders').select('id').eq('id', orderId).eq('owner_id', who.userId).maybeSingle();
        if (!owned) return json({ error: 'Not your order' }, 403);
      }
      return await submitOrder(orderId, Boolean(body?.send_to_production));
    }

    return json({ error: 'Unknown action' }, 400);
  } catch (e) {
    console.error(e);
    return json({ error: e instanceof Error ? e.message : 'Unexpected error' }, 500);
  }
});
