import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors';
import { createClient } from 'npm:@supabase/supabase-js@2';
import { enforceMaintenance } from '../_shared/maintenance.ts';
import { canBrowsePodCatalogue } from '../_shared/pod-catalogue-access.ts';
import { resolveOrderPodSettings, submitImportedPodOrder, canSubmitPodOrder } from '../_shared/shop-pod.ts';

const API = 'https://api.printify.com/v1';
const SERVICE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;

const admin = createClient(Deno.env.get('SUPABASE_URL')!, SERVICE_KEY);

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    status,
  });

const settings = async () => {
  const { data } = await admin
    .from('admin_settings')
    .select('key, value')
    .in('key', ['printify_api_token', 'printify_shop_id', 'printify_fulfillment_mode']);
  const get = (k: string) => (data ?? []).find((r: any) => r.key === k)?.value ?? '';
  return {
    token: get('printify_api_token'),
    shopId: get('printify_shop_id'),
    mode: get('printify_fulfillment_mode') || 'draft',
  };
};

const printify = async (token: string, path: string, init: RequestInit = {}) => {
  const res = await fetch(`${API}${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
      ...(init.headers ?? {}),
    },
  });
  const text = await res.text();
  let body: any = null;
  try { body = text ? JSON.parse(text) : null; } catch { body = { raw: text }; }
  if (!res.ok) {
    throw new Error(body?.message || body?.error || `Printify request failed (${res.status})`);
  }
  return body;
};

/** Who is calling: an internal service call, an admin, or a store owner. */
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
  const imported = await submitImportedPodOrder(admin, orderId, 'printify', force, settings);
  if (imported) return json(imported);
  const { token, shopId, mode } = await settings();
  if (!token) return json({ error: 'Printify is not connected yet. Add the API token in Admin → Integrations.' }, 400);
  if (!shopId) return json({ error: 'No Printify shop selected yet.' }, 400);

  const { data: order } = await admin
    .from('orders')
    .select('*, order_items(*)')
    .eq('id', orderId)
    .maybeSingle();
  if (!order) return json({ error: 'Order not found' }, 404);
  if ((order as any).printify_order_id) {
    return json({ ok: true, already: true, printify_order_id: (order as any).printify_order_id });
  }

  const items = ((order as any).order_items ?? []) as any[];
  const productIds = items.map((i) => i.product_id).filter(Boolean);
  const { data: products } = await admin
    .from('products')
    .select('id, title, printify_enabled, printify_blueprint_id, printify_print_provider_id, printify_variant_id, pod_design_url')
    .in('id', productIds.length ? productIds : ['00000000-0000-0000-0000-000000000000']);
  const byId = new Map((products ?? []).map((p: any) => [p.id, p]));

  const lineItems: any[] = [];
  for (const item of items) {
    const p: any = byId.get(item.product_id);
    if (!p?.printify_enabled) continue;
    if (!p.printify_blueprint_id || !p.printify_print_provider_id || !p.printify_variant_id) {
      return json({ error: `"${p.title}" is missing its Printify blueprint, provider or variant.` }, 400);
    }

    const artworkUrl = (item.customization?.artwork_url as string | undefined) || p.pod_design_url || undefined;
    if (!artworkUrl) {
      return json({ error: `"${p.title}" has no uploaded design to print.` }, 400);
    }

    const upload = await printify(token, '/uploads/images.json', {
      method: 'POST',
      body: JSON.stringify({
        file_name: `order-${(order as any).order_number}-${item.id}.png`,
        url: artworkUrl,
      }),
    });

    lineItems.push({
      print_provider_id: Number(p.printify_print_provider_id),
      blueprint_id: Number(p.printify_blueprint_id),
      variant_id: Number(p.printify_variant_id),
      quantity: Number(item.quantity) || 1,
      print_areas: {
        front: [{ id: upload.id, x: 0.5, y: 0.5, scale: 1, angle: 0 }],
      },
    });
  }

  if (!lineItems.length) return json({ error: 'No print-on-demand items in this order.' }, 400);

  const created = await printify(token, `/shops/${shopId}/orders.json`, {
    method: 'POST',
    body: JSON.stringify({
      external_id: (order as any).order_number,
      label: (order as any).order_number,
      line_items: lineItems,
      shipping_method: 1,
      send_shipping_notification: false,
      address_to: {
        first_name: String((order as any).customer_name || '').split(' ')[0] || 'Customer',
        last_name: String((order as any).customer_name || '').split(' ').slice(1).join(' ') || '.',
        email: (order as any).customer_email || 'orders@curatordistrict.com',
        phone: (order as any).customer_phone,
        country: (order as any).country || 'IN',
        region: (order as any).state || '',
        address1: (order as any).address_line1,
        address2: (order as any).address_line2 || '',
        city: (order as any).city,
        zip: (order as any).postal_code,
      },
    }),
  });

  const printifyOrderId = created?.id ?? created?.data?.id ?? null;
  let status = 'draft';

  if ((force || mode === 'auto') && printifyOrderId) {
    try {
      await printify(token, `/shops/${shopId}/orders/${printifyOrderId}/send_to_production.json`, { method: 'POST' });
      status = 'in_production';
    } catch (e) {
      console.error('send_to_production failed', e);
      status = 'draft';
    }
  }

  await admin
    .from('orders')
    .update({ printify_order_id: printifyOrderId, printify_status: status })
    .eq('id', orderId);

  return json({ ok: true, printify_order_id: printifyOrderId, printify_status: status });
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

    if (action === 'test' || action === 'shops') {
      if (!who.isAdmin) return json({ error: 'Admins only' }, 403);
      const { token } = await settings();
      if (!token) return json({ ok: false, error: 'Add your Printify API token first.' }, 200);
      const shops = await printify(token, '/shops.json');
      return json({ ok: true, shops });
    }

    if (action === 'blueprints' || action === 'providers' || action === 'variants') {
      const { data: shop } = who.userId ? await admin.from('subadmin_profiles').select('is_active, is_customizable, pod_catalogue_mode').eq('user_id', who.userId).maybeSingle() : { data: null };
      const { data: isSubadmin } = who.userId ? await admin.rpc('has_role', { _user_id: who.userId, _role: 'subadmin' }) : { data: false };
      if (!canBrowsePodCatalogue(who.isAdmin, Boolean(isSubadmin), shop)) return json({ error: 'Your shop uses the admin-approved catalogue.' }, 403);
      const { token } = await settings();
      if (!token) return json({ error: 'Add your Printify API token first.' }, 400);
      const bp = Number(body?.blueprint_id);
      const pp = Number(body?.provider_id);
      if (action === 'blueprints') {
        const list = await printify(token, '/catalog/blueprints.json');
        return json({ ok: true, items: (list ?? []).map((b: any) => ({ id: b.id, title: b.title, brand: b.brand, image: b.images?.[0] ?? null })) });
      }
      if (!Number.isSafeInteger(bp) || bp <= 0) return json({ error: 'Valid blueprint_id required' }, 400);
      if (action === 'providers') {
        const list = await printify(token, `/catalog/blueprints/${bp}/print_providers.json`);
        return json({ ok: true, items: (list ?? []).map((x: any) => ({ id: x.id, title: x.title })) });
      }
      if (!Number.isSafeInteger(pp) || pp <= 0) return json({ error: 'Valid provider_id required' }, 400);
      const v = await printify(token, `/catalog/blueprints/${bp}/print_providers/${pp}/variants.json`);
      return json({ ok: true, items: (v?.variants ?? []).map((x: any) => ({ id: x.id, title: x.title })) });
    }

    if (action === 'submit_order') {
      const orderId = String(body?.order_id ?? '');
      if (!/^[0-9a-f-]{36}$/i.test(orderId)) return json({ error: 'Invalid order id' }, 400);

      if (!who.internal && !who.isAdmin) {
        if (!who.userId) return json({ error: 'Sign in required' }, 401);
        const { data: owned } = await admin.from('orders').select('id').eq('id', orderId).eq('owner_id', who.userId).maybeSingle();
        if (!owned) return json({ error: 'Not your order' }, 403);
      }
      return await submitOrder(orderId, Boolean(body?.send_to_production));
    }

    if (action === 'auto_submit') {
      // Called right after checkout / payment. Only submits when the store is in automatic mode.
      const orderId = String(body?.order_id ?? '');
      if (!/^[0-9a-f-]{36}$/i.test(orderId)) return json({ error: 'Invalid order id' }, 400);
      const { mode, token } = await resolveOrderPodSettings(admin, orderId, 'printify', settings);
      if (!token || mode !== 'auto') return json({ ok: true, skipped: true });
      return await submitOrder(orderId, false);
    }

    if (action === 'order_status') {
      if (!who.isAdmin) return json({ error: 'Admins only' }, 403);
      const { token, shopId } = await settings();
      const id = String(body?.printify_order_id ?? '');
      if (!token || !shopId || !id) return json({ error: 'Missing Printify details' }, 400);
      const order = await printify(token, `/shops/${shopId}/orders/${id}.json`);
      return json({ ok: true, status: order?.status ?? null, order });
    }

    return json({ error: 'Unknown action' }, 400);
  } catch (e) {
    console.error(e);
    return json({ error: e instanceof Error ? e.message : 'Unexpected error' }, 500);
  }
});
