import { describe, expect, it, vi, afterEach } from 'vitest';
import { quoteDelivery, shippingAmount } from '../../supabase/functions/_shared/shipping-quotes';

describe('Checkout delivery quotes', () => {
  afterEach(() => vi.unstubAllGlobals());
  it('quotes the exact Printify variant, quantity and destination without creating an order', async () => {
    const request = vi.fn().mockResolvedValue({ ok: true, json: async () => ({ standard: 849 }) });
    vi.stubGlobal('fetch', request);
    vi.stubGlobal('AbortSignal', { timeout: () => new AbortController().signal });
    const admin = { from: () => ({ select: () => ({ in: async () => ({ data: [{ key: 'printify_api_token', value: 'test-token' }, { key: 'printify_shop_id', value: 'test-shop' }], error: null }) }) }) };
    const result = await quoteDelivery(admin, 'owner', [{ p: { printify_enabled: true, printify_variant_id: 41632, printify_blueprint_id: 9, printify_print_provider_id: 5 }, item: { quantity: 2 }, lineTotal: 40 }], { customer_name: 'Quote Test', country: 'US', state: 'CA', postal_code: '94105', city: 'San Francisco', address_line1: '1 Market Street' }, [], null);
    expect(result.fee).toBe(8.49);
    expect(request.mock.calls[0][0]).toBe('https://api.printify.com/v1/shops/test-shop/orders/shipping.json');
    const body = JSON.parse(request.mock.calls[0][1].body);
    expect(body.line_items).toEqual([{ blueprint_id: 9, print_provider_id: 5, variant_id: 41632, quantity: 2 }]);
    expect(body.address_to.region).toBe('CA');
    expect(body.address_to.zip).toBe('94105');
  });
  it('converts Printify cents to dollars without inventing a free rate', () => {
    expect(shippingAmount(799, true)).toBe(7.99);
    expect(() => shippingAmount(undefined, true)).toThrow();
    expect(() => shippingAmount(-1)).toThrow();
  });
  it('preserves a provider-confirmed zero rate', () => { expect(shippingAmount(0, true)).toBe(0); });
  it('adds store handling once to configured delivery', async () => {
    const admin = { from: () => ({ select: () => ({ in: async () => ({ data: [], error: null }) }) }) };
    expect(await quoteDelivery(admin, 'shop', [{ p: {}, item: { quantity: 2 }, lineTotal: 40 }], { postal_code: '10001', state: 'NY', city: 'New York' }, [], { default_rate: 5, handling_fee: 2 })).toEqual({ fee: 7, handling: 2, zoneId: null });
  });
});