// Pure Prodigi helpers (no network, no database) so they can be unit tested.
// Prodigi Print API v4: https://www.prodigi.com/print-api/docs/reference/

export type ProdigiEnvironment = 'live' | 'sandbox';

export const prodigiBase = (env: ProdigiEnvironment) =>
  env === 'sandbox' ? 'https://api.sandbox.prodigi.com/v4.0' : 'https://api.prodigi.com/v4.0';

export const PRODIGI_SHIPPING_METHODS = ['Budget', 'Standard', 'Express', 'Overnight'] as const;
export type ProdigiShippingMethod = typeof PRODIGI_SHIPPING_METHODS[number];
export const shippingMethodOf = (value: unknown): ProdigiShippingMethod =>
  (PRODIGI_SHIPPING_METHODS as readonly string[]).includes(String(value)) ? value as ProdigiShippingMethod : 'Standard';

const SKU = /^[A-Za-z0-9][A-Za-z0-9._-]{1,79}$/;

/**
 * One sellable Prodigi option is a SKU plus its required attributes
 * (e.g. frame colour, canvas wrap). We store it as one string:
 *   GLOBAL-FRA-CAN-16X20?color=black&wrap=White
 */
export function encodeProdigiVariant(sku: string, attributes: Record<string, string> = {}) {
  if (!SKU.test(sku)) throw new Error('Invalid Prodigi SKU');
  const keys = Object.keys(attributes).sort();
  if (!keys.length) return sku;
  return `${sku}?${keys.map((k) => `${encodeURIComponent(k)}=${encodeURIComponent(attributes[k])}`).join('&')}`;
}

export function parseProdigiVariant(value: unknown): { sku: string; attributes: Record<string, string> } {
  const raw = String(value ?? '').trim();
  const [sku, query = ''] = raw.split('?', 2);
  if (!SKU.test(sku)) throw new Error('A product is missing its Prodigi SKU.');
  const attributes: Record<string, string> = {};
  for (const [k, v] of new URLSearchParams(query)) if (k) attributes[k] = v;
  return { sku, attributes };
}

/** Human label for an option, e.g. "Color: black · Wrap: White". */
export const variantLabel = (attributes: Record<string, string>) =>
  Object.entries(attributes).map(([k, v]) => `${k[0].toUpperCase()}${k.slice(1)}: ${v}`).join(' · ') || 'Standard';

/** Every attribute combination Prodigi lists for a SKU (from GET /products/{sku}). */
export function productOptions(product: any) {
  const seen = new Set<string>();
  const out: { id: string; title: string }[] = [];
  for (const variant of product?.variants ?? []) {
    const attributes: Record<string, string> = {};
    for (const [k, v] of Object.entries(variant?.attributes ?? {})) attributes[k] = String(v);
    const id = encodeProdigiVariant(String(product.sku), attributes);
    if (seen.has(id)) continue;
    seen.add(id);
    out.push({ id, title: variantLabel(attributes) });
  }
  if (!out.length && product?.sku) out.push({ id: encodeProdigiVariant(String(product.sku)), title: 'Standard' });
  return out;
}

export function prodigiRecipient(order: any) {
  const country = String(order.country || '').trim().slice(0, 2).toUpperCase();
  if (!/^[A-Z]{2}$/.test(country)) throw new Error('The order has no valid country.');
  if (!order.address_line1 || !order.city || !order.postal_code) throw new Error('The order address is incomplete.');
  return {
    name: String(order.customer_name || 'Customer').slice(0, 100),
    email: order.customer_email || undefined,
    phoneNumber: order.customer_phone || undefined,
    address: {
      line1: order.address_line1,
      line2: order.address_line2 || undefined,
      postalOrZipCode: order.postal_code,
      countryCode: country,
      townOrCity: order.city,
      stateOrCounty: order.state || undefined,
    },
  };
}

/** Line for POST /Orders. Only https artwork is ever sent to the printer. */
export function prodigiItem(item: any, product: any) {
  const { sku, attributes } = parseProdigiVariant(product?.prodigi_sku);
  const art = item?.customization?.artwork_url || product?.pod_design_url;
  if (typeof art !== 'string' || !/^https:\/\//i.test(art)) throw new Error(`"${product?.title ?? 'Item'}" has no design to print.`);
  const copies = Number(item?.quantity);
  if (!Number.isInteger(copies) || copies < 1 || copies > 100) throw new Error('Invalid quantity.');
  return {
    merchantReference: String(item.id ?? '').slice(0, 100) || undefined,
    sku,
    copies,
    sizing: 'fillPrintArea',
    attributes,
    assets: [{ printArea: 'default', url: art }],
  };
}

/** Prodigi order → CD status. Prodigi stages: InProgress | Complete | Cancelled. */
export function prodigiStatus(order: any): 'submitted' | 'in_production' | 'shipped' | 'complete' | 'cancelled' | 'issue' {
  const stage = String(order?.status?.stage ?? '');
  const details = order?.status?.details ?? {};
  if (stage === 'Cancelled') return 'cancelled';
  if (stage === 'Complete') return 'complete';
  if (Object.values(details).some((d) => d === 'Error') || (order?.status?.issues ?? []).length) return 'issue';
  if (details.shipping === 'InProgress' || details.shipping === 'Complete' || prodigiShipments(order).length) return 'shipped';
  if (details.inProduction === 'InProgress' || details.inProduction === 'Complete') return 'in_production';
  return 'submitted';
}

/** Shipments with safe (https) tracking links only. */
export function prodigiShipments(order: any) {
  return (order?.shipments ?? []).flatMap((s: any) => {
    const number = String(s?.tracking?.number ?? '').trim();
    const url = typeof s?.tracking?.url === 'string' && /^https:\/\//i.test(s.tracking.url) ? s.tracking.url : '';
    if (!number && !url) return [];
    return [{ carrier: String(s?.carrier?.name ?? ''), tracking_number: number, tracking_url: url }];
  });
}

/** Per-order callback secret: HMAC(api key, CD order id). Nothing extra to store. */
export async function callbackToken(apiKey: string, orderId: string) {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(apiKey), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = new Uint8Array(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(`prodigi-callback:${orderId}`)));
  return Array.from(sig, (b) => b.toString(16).padStart(2, '0')).join('');
}

export function safeEqual(a: string, b: string) {
  let diff = a.length ^ b.length;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ (b.charCodeAt(i) || 0);
  return diff === 0;
}

/** Shipping cost (USD) for the chosen method from a POST /quotes response. */
export function quotedShipping(result: any, method: ProdigiShippingMethod) {
  const quote = (result?.quotes ?? []).find((q: any) => String(q?.shipmentMethod).toLowerCase() === method.toLowerCase());
  const shipping = quote?.costSummary?.shipping;
  if (!shipping || shipping.currency !== 'USD') throw new Error('Delivery quote is unavailable for this address. Please contact the shop.');
  const amount = Number(shipping.amount);
  if (!Number.isFinite(amount) || amount < 0) throw new Error('Delivery quote is unavailable for this address. Please contact the shop.');
  return Math.round(amount * 100) / 100;
}
