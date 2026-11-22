// Prodigi network + database helpers used by prodigi-fulfill, prodigi-webhook and shipping quotes.
import {
  callbackToken, prodigiBase, prodigiItem, prodigiRecipient, prodigiShipments, prodigiStatus,
  shippingMethodOf, parseProdigiVariant, quotedShipping, type ProdigiEnvironment,
} from './prodigi-rules.ts';

export type ProdigiSettings = { apiKey: string; env: ProdigiEnvironment; mode: 'manual' | 'auto'; shippingMethod: ReturnType<typeof shippingMethodOf> };

/** The key is saved write-only from Admin → Print on demand (admin_settings.prodigi_api_key). */
export async function prodigiSettings(admin: any): Promise<ProdigiSettings> {
  const { data, error } = await admin.from('admin_settings').select('key,value')
    .in('key', ['prodigi_api_key', 'prodigi_environment', 'prodigi_fulfillment_mode', 'prodigi_shipping_method']);
  if (error) throw new Error('Unable to load Prodigi settings.');
  const get = (k: string) => (data ?? []).find((r: any) => r.key === k)?.value ?? '';
  return {
    apiKey: get('prodigi_api_key') || Deno.env.get('PRODIGI_API_KEY') || '',
    env: get('prodigi_environment') === 'sandbox' ? 'sandbox' : 'live',
    mode: get('prodigi_fulfillment_mode') === 'auto' ? 'auto' : 'manual',
    shippingMethod: shippingMethodOf(get('prodigi_shipping_method')),
  };
}

export async function prodigiRequest(s: ProdigiSettings, path: string, init: RequestInit = {}) {
  if (!s.apiKey) throw new Error('Prodigi is not connected yet. Add the API key in Admin → Print on demand.');
  const res = await fetch(`${prodigiBase(s.env)}${path}`, {
    ...init,
    headers: { 'X-API-Key': s.apiKey, 'Content-Type': 'application/json', ...(init.headers ?? {}) },
    signal: AbortSignal.timeout(20000),
  });
  const text = await res.text();
  let body: any = null;
  try { body = text ? JSON.parse(text) : null; } catch { body = null; }
  if (!res.ok) {
    // Never log or relay raw bodies: they can echo request data.
    console.error('Prodigi request failed', res.status);
    const reason = res.status === 401 || res.status === 403
      ? 'Prodigi rejected the API key. Check the key and the Live/Sandbox setting.'
      : (body?.failures ? 'Prodigi could not accept this order. Check the SKU, options and address.' : `Prodigi returned ${res.status}.`);
    throw new Error(reason);
  }
  return body;
}

const callbackUrl = async (s: ProdigiSettings, orderId: string) =>
  `${Deno.env.get('SUPABASE_URL')}/functions/v1/prodigi-webhook?order=${orderId}&token=${await callbackToken(s.apiKey, orderId)}`;

/** Sends the Prodigi items of a paid order. Safe to call twice (idempotent). */
export async function submitProdigiOrder(admin: any, orderId: string) {
  const s = await prodigiSettings(admin);
  const { data: order } = await admin.from('orders').select('*, order_items(*)').eq('id', orderId).maybeSingle();
  if (!order) return { status: 404, body: { error: 'Order not found' } };
  if (order.prodigi_order_id) return { status: 200, body: { ok: true, already: true, prodigi_order_id: order.prodigi_order_id, prodigi_status: order.prodigi_status } };

  const items = (order.order_items ?? []) as any[];
  const ids = items.map((i) => i.product_id).filter(Boolean);
  const { data: products } = await admin.from('products').select('id,title,pod_provider,prodigi_sku,pod_design_url')
    .in('id', ids.length ? ids : ['00000000-0000-0000-0000-000000000000']);
  const byId = new Map((products ?? []).map((p: any) => [p.id, p]));
  const lines = items.filter((i) => (byId.get(i.product_id) as any)?.pod_provider === 'prodigi')
    .map((i) => prodigiItem(i, byId.get(i.product_id)));
  if (!lines.length) return { status: 400, body: { error: 'No Prodigi items in this order.' } };

  const created = await prodigiRequest(s, '/Orders', {
    method: 'POST',
    body: JSON.stringify({
      merchantReference: String(order.order_number || order.id).slice(0, 100),
      idempotencyKey: `cd-${order.id}`,
      shippingMethod: s.shippingMethod,
      callbackUrl: await callbackUrl(s, order.id),
      recipient: prodigiRecipient(order),
      items: lines,
      metadata: { cd_order_id: order.id },
    }),
  });
  const pOrder = created?.order;
  if (!pOrder?.id) return { status: 502, body: { error: 'Prodigi did not return an order.' } };
  const status = prodigiStatus(pOrder);
  await admin.from('orders').update({ prodigi_order_id: String(pOrder.id), prodigi_status: status }).eq('id', orderId);
  return { status: 200, body: { ok: true, prodigi_order_id: String(pOrder.id), prodigi_status: status, outcome: created?.outcome } };
}

/** Re-reads the order from Prodigi (never trusts webhook bodies) and saves status + tracking. */
export async function syncProdigiOrder(admin: any, orderId: string) {
  const s = await prodigiSettings(admin);
  const { data: order } = await admin.from('orders').select('id,status,prodigi_order_id,tracking_number').eq('id', orderId).maybeSingle();
  if (!order?.prodigi_order_id) return null;
  const result = await prodigiRequest(s, `/Orders/${encodeURIComponent(order.prodigi_order_id)}`);
  const pOrder = result?.order;
  if (!pOrder) return null;
  const status = prodigiStatus(pOrder);
  const shipments = prodigiShipments(pOrder);
  const patch: Record<string, unknown> = { prodigi_status: status };
  if (shipments.length) {
    const first = shipments[0];
    patch.carrier = first.carrier || null;
    patch.tracking_number = shipments.map((x: any) => x.tracking_number).filter(Boolean).join(', ') || null;
    patch.tracking_url = first.tracking_url || null;
    if (['pending', 'confirmed', 'packed'].includes(order.status)) patch.status = 'shipped';
  }
  await admin.from('orders').update(patch).eq('id', orderId);
  return { prodigi_status: status, shipments };
}

/** Delivery fee for a group of Prodigi checkout lines (USD). */
export async function quoteProdigiShipping(admin: any, group: any[], address: any) {
  const s = await prodigiSettings(admin);
  const items = group.map((l) => {
    const { sku, attributes } = parseProdigiVariant(l.p.prodigi_sku);
    return { sku, copies: l.item.quantity, attributes, assets: [{ printArea: 'default' }] };
  });
  const country = String(address.country || '').slice(0, 2).toUpperCase();
  const result = await prodigiRequest(s, '/quotes', {
    method: 'POST',
    body: JSON.stringify({ shippingMethod: s.shippingMethod, destinationCountryCode: country, currencyCode: 'USD', items }),
  });
  return quotedShipping(result, s.shippingMethod);
}
