export type PodProvider = 'printify' | 'printful';
declare const Deno: { env: { get(name: string): string | undefined } };
export function canManageShopPod(isSubadmin: boolean, shop: { is_active: boolean; store_type: string; allowed_pages?: string[] } | null) {
  return isSubadmin && Boolean(shop?.is_active) && shop?.store_type === 'own';
}
export function importedVariants(provider: PodProvider, product: any) {
  const variants = provider === 'printify' ? product.variants : product.sync_variants;
  return (variants ?? []).filter((v: any) => provider === 'printify' ? v.is_enabled && v.is_available !== false : v.synced && !v.is_ignored).map((v: any) => ({
    id: String(v.id), title: String(v.title || v.name || v.size || v.id),
    price: provider === 'printify' ? Number(v.price) / 100 : Number(v.retail_price),
    currency: provider === 'printify' ? 'USD' : v.currency,
  })).filter((v: any) => Number.isFinite(v.price) && v.price > 0);
}
export function canSubmitPodOrder(who: { internal: boolean; isAdmin: boolean; userId: string | null }, order: { owner_id: string; user_id: string | null; payment_method: string; payment_status: string; status: string }, automatic: boolean) {
  if (order.status === 'cancelled') return false;
  const authorized = who.internal || who.isAdmin || who.userId === order.owner_id || (automatic && Boolean(who.userId) && who.userId === order.user_id);
  return authorized && order.payment_status === 'paid' && order.payment_method === 'online';
}
const encoder = new TextEncoder();
async function encryptionKey() {
  const secret = Deno.env.get('POD_ACCOUNT_ENCRYPTION_KEY');
  if (!secret) throw new Error('Private print account storage is not configured. Contact the administrator.');
  return crypto.subtle.importKey('raw', await crypto.subtle.digest('SHA-256', encoder.encode(secret)), 'AES-GCM', false, ['encrypt', 'decrypt']);
}
export async function encryptPodToken(token: string) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const bytes = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await encryptionKey(), encoder.encode(token)));
  return btoa(String.fromCharCode(...iv, ...bytes));
}
export async function decryptPodToken(ciphertext: string) {
  const bytes = Uint8Array.from(atob(ciphertext), c => c.charCodeAt(0));
  return new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: bytes.slice(0, 12) }, await encryptionKey(), bytes.slice(12)));
}
export async function podRequest(provider: PodProvider, token: string, shopId: string, path: string, init: RequestInit = {}) {
  const headers: Record<string, string> = { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json', 'User-Agent': 'CuratorDistrict/1.0' };
  if (provider === 'printful' && shopId) headers['X-PF-Store-Id'] = shopId;
  const response = await fetch(`${provider === 'printify' ? 'https://api.printify.com/v1' : 'https://api.printful.com'}${path}`, { ...init, headers, signal: AbortSignal.timeout(15000) });
  if (!response.ok) {
    // Provider responses can echo credentials or request fields: never relay or log raw bodies.
    console.error('Print partner request failed', provider, response.status);
    throw new Error(`${provider === 'printify' ? 'Printify' : 'Printful'} returned ${response.status}. Check account permissions, store selection and service availability.`);
  }
  return response.json();
}
export async function resolveOrderPodSettings(admin: any, orderId: string, provider: PodProvider, fallback: () => Promise<any>) {
  const { data: order, error } = await admin.from('orders').select('owner_id, order_items(product_id)').eq('id', orderId).maybeSingle();
  if (error || !order) throw new Error('Order not found');
  const ids = (order.order_items ?? []).map((i: any) => i.product_id).filter(Boolean);
  const { data: products, error: pe } = await admin.from('products').select('owner_id, pod_provider, printify_enabled, pod_account_id').in('id', ids);
  if (pe) throw new Error('Could not read order products');
  const relevant = (products ?? []).filter((p: any) => p.pod_provider === provider || (provider === 'printify' && p.printify_enabled));
  if (!relevant.length) return { token: '', shopId: '', storeId: '', mode: 'draft' };
  if (relevant.some((p: any) => p.owner_id !== order.owner_id)) throw new Error('Order products do not belong to this shop');
  const bindings = new Set(relevant.map((p: any) => p.pod_account_id || 'platform'));
  if (bindings.size !== 1) throw new Error('This order mixes platform and shop print accounts. Split these products into separate orders.');
  const accountId = relevant[0].pod_account_id;
  if (!accountId) return fallback();
  const { data: account } = await admin.from('shop_pod_accounts').select('*').eq('id', accountId).eq('owner_id', order.owner_id).eq('provider', provider).eq('is_active', true).maybeSingle();
  const { data: shop } = await admin.from('subadmin_profiles').select('is_active').eq('user_id', order.owner_id).maybeSingle();
  if (!account || !shop?.is_active) throw new Error('The shop print account is disconnected or the shop is inactive. Reconnect the original account before fulfillment.');
  return { token: await decryptPodToken(account.token_ciphertext), shopId: account.external_shop_id, storeId: account.external_shop_id, mode: account.fulfillment_mode };
}
export async function submitImportedPodOrder(admin: any, orderId: string, provider: PodProvider, force: boolean, fallback: () => Promise<any>) {
  const { data: order, error } = await admin.from('orders').select('*,order_items(*)').eq('id',orderId).maybeSingle();
  if (error || !order) throw new Error('Order not found');
  const ids = (order.order_items ?? []).map((i: any) => i.product_id).filter(Boolean);
  const { data: products, error: pe } = await admin.from('products').select('id,owner_id,pod_provider,printify_enabled,pod_account_id,pod_external_product_id,pod_external_variant_id').in('id',ids);
  if (pe) throw new Error('Could not read order products');
  const relevant = (products ?? []).filter((p: any) => p.pod_provider === provider || (provider === 'printify' && p.printify_enabled));
  if (!relevant.some((p: any) => p.pod_account_id)) return null;
  const config = await resolveOrderPodSettings(admin,orderId,provider,fallback);
  const idColumn = `${provider}_order_id`, statusColumn = `${provider}_status`;
  if (order[idColumn]) return { ok: true, already: true, [idColumn]: order[idColumn], [statusColumn]: order[statusColumn] };
  const byId = new Map(relevant.map((p: any) => [p.id,p]));
  const items = (order.order_items ?? []).filter((i: any) => byId.has(i.product_id));
  for (const item of items) {
    const p: any = byId.get(item.product_id);
    if (!Number.isSafeInteger(item.quantity) || item.quantity < 1 || !p?.pod_external_variant_id || !p.pod_external_product_id) throw new Error('Invalid imported order option');
  }
  const confirm = force || config.mode === 'auto';
  let created: any;
  let status = 'draft';
  if (provider === 'printify') {
    const result = await podRequest(provider,config.token,config.shopId,`/shops/${config.shopId}/orders.json`, { method: 'POST',body: JSON.stringify({ external_id: order.id,label: order.order_number,line_items: items.map((i: any) => { const p: any = byId.get(i.product_id); return { product_id: p.pod_external_product_id,variant_id: Number(p.pod_external_variant_id),quantity: i.quantity }; }),shipping_method: 1,send_shipping_notification: false,address_to: { first_name: (order.customer_name || 'Customer').split(' ')[0],last_name: (order.customer_name || '').split(' ').slice(1).join(' ') || '.',email: order.customer_email || undefined,phone: order.customer_phone,country: order.country,region: order.state || '',address1: order.address_line1,address2: order.address_line2 || '',city: order.city,zip: order.postal_code } }) });
    created = result.id ?? result.data?.id;
    if (!created) throw new Error('Printify did not return an order ID');
    // Persist the draft before production so a failed production call cannot create a second order on retry.
    const { error: saveError } = await admin.from('orders').update({ [idColumn]: String(created),[statusColumn]: status }).eq('id',orderId);
    if (saveError) throw new Error('Partner created the order but CD could not record it. Contact the administrator before retrying.');
    if (confirm) { await podRequest(provider,config.token,config.shopId,`/shops/${config.shopId}/orders/${created}/send_to_production.json`, { method: 'POST' }); status = 'in_production'; }
  } else {
    const result = await podRequest(provider,config.token,config.storeId,`/orders?confirm=${confirm ? 'true' : 'false'}`, { method: 'POST',body: JSON.stringify({ external_id: order.id.replace(/-/g,'').slice(0,32),recipient: { name: order.customer_name,address1: order.address_line1,address2: order.address_line2 || '',city: order.city,state_name: order.state || '',country_code: order.country,zip: order.postal_code,email: order.customer_email || undefined,phone: order.customer_phone },items: items.map((i: any) => { const p: any = byId.get(i.product_id); return { sync_variant_id: Number(p.pod_external_variant_id),quantity: i.quantity }; }) }) });
    created = result.result?.id;
    if (!created) throw new Error('Printful did not return an order ID');
    status = confirm ? 'in_production' : 'draft';
  }
  const { error: saveError } = await admin.from('orders').update({ [idColumn]: String(created),[statusColumn]: status }).eq('id',orderId);
  if (saveError) throw new Error('Partner created the order but CD could not record it. Contact the administrator before retrying.');
  return { ok: true,[idColumn]: String(created),[statusColumn]: status };
}
