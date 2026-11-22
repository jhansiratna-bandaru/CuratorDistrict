import { decryptPodToken, podRequest } from './shop-pod.ts';
import { checkoutDelivery } from './shop-checkout-rules.ts';
import { quoteProdigiShipping } from './prodigi.ts';

export function shippingAmount(value: unknown, cents = false) {
  if (value == null || value === '' || !Number.isFinite(Number(value)) || Number(value) < 0) throw new Error('Delivery quote is unavailable for this address. Please contact the shop.');
  return Math.round(Number(value) * (cents ? 1 : 100)) / 100;
}

export async function quoteDelivery(admin: any, ownerId: string, lines: any[], address: any, zones: any[], settings: any) {
  const groups = new Map<string, any[]>();
  const ordinary: any[] = [];
  for (const line of lines) {
    const provider = line.p.pod_provider || (line.p.printify_enabled ? 'printify' : null);
    if (!provider) { ordinary.push(line); continue; }
    const key = `${provider}:${line.p.pod_account_id || 'platform'}`;
    groups.set(key, [...(groups.get(key) ?? []), line]);
  }
  const { data: rows, error } = await admin.from('admin_settings').select('key,value').in('key', ['printify_api_token','printify_shop_id','printful_api_token','printful_store_id']);
  if (error) throw new Error('Unable to load delivery configuration.');
  const setting = (key: string) => rows?.find((r: any) => r.key === key)?.value ?? '';
  const fees = await Promise.all([...groups.values()].map(async group => {
    const p = group[0].p;
    const provider = p.pod_provider || 'printify';
    // Books do not yet store page counts needed by Lulu's cost API; never invent a free quote.
    if (provider === 'lulu') {
      if (!settings && !zones.length) throw new Error('Book delivery rates have not been configured. Contact the shop before ordering.');
      return checkoutDelivery(zones, { ...settings, handling_fee: 0 }, address, group.reduce((s, l) => s + l.lineTotal, 0)).fee;
    }
    if (provider === 'prodigi') return quoteProdigiShipping(admin, group, address);
    let token: string, shopId: string;
    if (p.pod_account_id) {
      const { data: account } = await admin.from('shop_pod_accounts').select('*').eq('id', p.pod_account_id).eq('owner_id', ownerId).eq('provider', provider).eq('is_active', true).maybeSingle();
      if (!account) throw new Error('The original print account is disconnected. Contact the shop.');
      token = await decryptPodToken(account.token_ciphertext); shopId = account.external_shop_id;
    } else { token = setting(`${provider}_api_token`); shopId = setting(provider === 'printify' ? 'printify_shop_id' : 'printful_store_id'); }
    if (!token || (provider === 'printify' && !shopId)) throw new Error('The print partner is not connected. Contact the shop.');
    if (provider === 'printify') {
      const lineItems = group.map(l => {
        const variant = Number(l.p.pod_account_id ? l.p.pod_external_variant_id : l.p.printify_variant_id);
        if (!Number.isSafeInteger(variant) || variant < 1) throw new Error('A product is missing its shipping variant.');
        if (l.p.pod_account_id) return { product_id: l.p.pod_external_product_id, variant_id: variant, quantity: l.item.quantity };
        if (!l.p.printify_blueprint_id || !l.p.printify_print_provider_id) throw new Error('A product is missing its print provider.');
        return { blueprint_id: l.p.printify_blueprint_id, print_provider_id: l.p.printify_print_provider_id, variant_id: variant, quantity: l.item.quantity };
      });
      const result = await podRequest('printify', token, shopId, `/shops/${encodeURIComponent(shopId)}/orders/shipping.json`, { method: 'POST', body: JSON.stringify({ line_items: lineItems, address_to: { first_name: address.customer_name.split(' ')[0], last_name: address.customer_name.split(' ').slice(1).join(' ') || '.', email: address.customer_email, phone: address.customer_phone, country: address.country, region: address.state, address1: address.address_line1, address2: address.address_line2, city: address.city, zip: address.postal_code } }) });
      return shippingAmount(result.standard, true);
    }
    const items = await Promise.all(group.map(async l => {
      let variant = l.p.printful_variant_id;
      if (l.p.pod_account_id) {
        const synced = await podRequest('printful', token, shopId, `/store/variants/${encodeURIComponent(l.p.pod_external_variant_id)}`);
        variant = synced.result?.sync_variant?.variant_id;
      }
      if (!variant) throw new Error('A product is missing its shipping variant.');
      return { variant_id: Number(variant), quantity: l.item.quantity };
    }));
    const rates = await podRequest('printful', token, shopId, '/shipping/rates', { method: 'POST', body: JSON.stringify({ currency: 'USD', recipient: { address1: address.address_line1, address2: address.address_line2, city: address.city, state_code: address.state, country_code: address.country, zip: address.postal_code }, items }) });
    const standard = rates.result?.find((r: any) => r.id === 'STANDARD' && r.currency === 'USD');
    return shippingAmount(standard?.rate);
  }));
  const storeFee = ordinary.length ? checkoutDelivery(zones, { ...settings, handling_fee: 0 }, address, ordinary.reduce((s, l) => s + l.lineTotal, 0)).fee : 0;
  const handling = shippingAmount(settings?.handling_fee ?? 0);
  return { fee: Math.round((fees.reduce((s, f) => s + f, 0) + storeFee + handling) * 100) / 100, handling, zoneId: ordinary.length ? checkoutDelivery(zones, settings, address, ordinary.reduce((s, l) => s + l.lineTotal, 0)).zoneId : null };
}