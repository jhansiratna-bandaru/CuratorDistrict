export const SHOP_PAYMENT_METHOD = 'online';
export const SHOP_CURRENCY = 'usd';
export const SHOP_COUNTRY = 'US';
export function checkoutLine(price: number, quantity: number) {
  const cents = Math.round(price * 100);
  if (!Number.isFinite(price) || cents < 1 || !Number.isInteger(quantity) || quantity < 1 || quantity > 100) throw new Error('Invalid product price or quantity');
  return { unitPrice: cents / 100, lineTotal: cents * quantity / 100 };
}
export function checkoutDelivery(zones: any[], settings: any, address: { postal_code: string; state: string; city: string }, subtotal: number) {
  const region = `${address.state} ${address.city}`.toLowerCase();
  const zone = zones.find(z => z.postcode_prefixes?.some((p: string) => p.trim() && address.postal_code.startsWith(p.trim())))
    ?? zones.find(z => z.regions?.some((r: string) => r.trim() && region.includes(r.trim().toLowerCase())));
  const rate = zone?.free_over != null && subtotal >= Number(zone.free_over) ? 0 : Number(zone?.rate ?? settings?.default_rate ?? 0);
  const handling = Number(settings?.handling_fee ?? 0);
  if (![rate, handling].every(v => Number.isFinite(v) && v >= 0)) throw new Error('Invalid shop delivery settings');
  return { fee: Math.round((rate + handling) * 100) / 100, zoneId: zone?.id ?? null };
}
export type FlashSaleRule = { sale_price: number | string; starts_at: string; ends_at: string; is_active: boolean };
/** Sale price for a live flash sale that undercuts the regular price; otherwise null. */
export function activeFlashPrice(regular: number, sale: FlashSaleRule | null | undefined, now = Date.now()): number | null {
  if (!sale || !sale.is_active) return null;
  const price = Number(sale.sale_price);
  if (!Number.isFinite(price) || price <= 0 || price >= regular) return null;
  if (now < Date.parse(sale.starts_at) || now >= Date.parse(sale.ends_at)) return null;
  return Math.round(price * 100) / 100;
}

/**
 * Flash sale for one option of a grouped product. The sale is set on the group's "From" price,
 * and every option gets the same amount off (never below 1 cent). Ungrouped: option = from price.
 */
export function flashOptionPrice(optionPrice: number, groupFromPrice: number, sale: FlashSaleRule | null | undefined, now = Date.now()): number | null {
  const from = activeFlashPrice(groupFromPrice, sale, now);
  if (from == null) return null;
  const offCents = Math.round(groupFromPrice * 100) - Math.round(from * 100);
  const optionCents = Math.round(optionPrice * 100);
  const cents = optionCents - offCents;
  return cents >= 1 && cents < optionCents ? cents / 100 : null;
}

export type PromoRule = { code: string; discount_type: string; amount: number | string; min_spend: number | string; max_uses: number | null; used_count: number; is_active: boolean; starts_at: string; ends_at: string | null };
/** Stripe needs at least this much left on the product lines after a discount. */
export const MIN_CHARGE_AFTER_DISCOUNT = 0.5;
export function promoDiscount(promo: PromoRule | null | undefined, subtotal: number, now = Date.now()): { discount: number } | { error: string } {
  if (!promo || !promo.is_active) return { error: 'This promo code is not valid.' };
  if (now < Date.parse(promo.starts_at)) return { error: 'This promo code is not active yet.' };
  if (promo.ends_at && now >= Date.parse(promo.ends_at)) return { error: 'This promo code has expired.' };
  if (promo.max_uses != null && promo.used_count >= promo.max_uses) return { error: 'This promo code has been fully used.' };
  const minSpend = Number(promo.min_spend) || 0;
  if (subtotal < minSpend) return { error: `Spend at least $${minSpend.toFixed(2)} to use this code.` };
  const amount = Number(promo.amount);
  if (!Number.isFinite(amount) || amount <= 0) return { error: 'This promo code is not valid.' };
  const raw = promo.discount_type === 'percent' ? subtotal * Math.min(amount, 100) / 100 : amount;
  const cap = Math.max(0, subtotal - MIN_CHARGE_AFTER_DISCOUNT);
  return { discount: Math.round(Math.min(raw, cap) * 100) / 100 };
}

/** Split a discount (cents) across line totals (cents) proportionally; parts always sum to the discount. */
export function allocateDiscount(lineCents: number[], discountCents: number): number[] {
  const total = lineCents.reduce((s, c) => s + c, 0);
  if (!total || discountCents <= 0) return lineCents.map(() => 0);
  const parts = lineCents.map(c => Math.floor(c * discountCents / total));
  let left = discountCents - parts.reduce((s, p) => s + p, 0);
  for (let i = 0; left > 0; i = (i + 1) % parts.length) { if (parts[i] < lineCents[i]) { parts[i]++; left--; } }
  return parts;
}
