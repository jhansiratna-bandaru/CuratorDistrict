import { describe, it, expect } from 'vitest';
import { SHOP_PAYMENT_METHOD, SHOP_CURRENCY, SHOP_COUNTRY, checkoutLine, checkoutDelivery } from '../../supabase/functions/_shared/shop-checkout-rules';
describe('US own-shop payments', () => {
  it('uses online payment only, never cash on delivery', () => { expect(SHOP_PAYMENT_METHOD).toBe('online'); });
  it('charges US shops in USD', () => { expect(SHOP_CURRENCY).toBe('usd'); expect(SHOP_COUNTRY).toBe('US'); });
  it('uses exact cents and rejects invalid quantities', () => {
    expect(checkoutLine(23.99, 2)).toEqual({ unitPrice: 23.99, lineTotal: 47.98 });
    expect(() => checkoutLine(23.99, 0)).toThrow();
    expect(() => checkoutLine(-1, 1)).toThrow();
  });
  it('includes handling even when zone delivery is free', () => {
    expect(checkoutDelivery([{ id: 'zone', postcode_prefixes: ['100'], free_over: 50, rate: 10 }], { handling_fee: 2 }, { postal_code: '10001', state: 'NY', city: 'New York' }, 60)).toEqual({ fee: 2, zoneId: 'zone' });
  });
});