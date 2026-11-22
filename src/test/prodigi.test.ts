import { describe, expect, it } from 'vitest';
import {
  callbackToken, encodeProdigiVariant, parseProdigiVariant, prodigiBase, prodigiItem, prodigiRecipient,
  prodigiShipments, prodigiStatus, productOptions, quotedShipping, safeEqual, shippingMethodOf,
} from '../../supabase/functions/_shared/prodigi-rules';

describe('Prodigi print on demand', () => {
  it('uses the right live and sandbox APIs', () => {
    expect(prodigiBase('live')).toBe('https://api.prodigi.com/v4.0');
    expect(prodigiBase('sandbox')).toBe('https://api.sandbox.prodigi.com/v4.0');
  });

  it('round-trips a SKU with its options', () => {
    const id = encodeProdigiVariant('GLOBAL-FRA-CAN-16X20', { wrap: 'White', color: 'black' });
    expect(id).toBe('GLOBAL-FRA-CAN-16X20?color=black&wrap=White');
    expect(parseProdigiVariant(id)).toEqual({ sku: 'GLOBAL-FRA-CAN-16X20', attributes: { color: 'black', wrap: 'White' } });
    expect(parseProdigiVariant('GLOBAL-CFPM-16X20')).toEqual({ sku: 'GLOBAL-CFPM-16X20', attributes: {} });
    expect(() => parseProdigiVariant('')).toThrow();
    expect(() => parseProdigiVariant('bad sku/../x')).toThrow();
  });

  it('lists each distinct option of a product', () => {
    const options = productOptions({ sku: 'GLOBAL-CFPM-16X20', variants: [
      { attributes: { color: 'black' } }, { attributes: { color: 'white' } }, { attributes: { color: 'black' } },
    ] });
    expect(options.map((o) => o.id)).toEqual(['GLOBAL-CFPM-16X20?color=black', 'GLOBAL-CFPM-16X20?color=white']);
    expect(options[0].title).toBe('Color: black');
    expect(productOptions({ sku: 'GLOBAL-POST-16X20', variants: [] })).toEqual([{ id: 'GLOBAL-POST-16X20', title: 'Standard' }]);
  });

  it('builds the recipient and line items', () => {
    const order = { customer_name: 'Ana Lee', customer_email: 'a@x.test', customer_phone: '', address_line1: '1 Main St', address_line2: '', city: 'Austin', state: 'TX', postal_code: '78701', country: 'us' };
    expect(prodigiRecipient(order).address).toEqual({ line1: '1 Main St', line2: undefined, postalOrZipCode: '78701', countryCode: 'US', townOrCity: 'Austin', stateOrCounty: 'TX' });
    expect(() => prodigiRecipient({ ...order, city: '' })).toThrow();
    const item = { id: 'item-1', quantity: 2, customization: { artwork_url: 'https://cdn.test/art.png' } };
    const product = { title: 'Print', prodigi_sku: 'GLOBAL-CFPM-16X20?color=black', pod_design_url: 'https://cdn.test/default.png' };
    expect(prodigiItem(item, product)).toEqual({ merchantReference: 'item-1', sku: 'GLOBAL-CFPM-16X20', copies: 2, sizing: 'fillPrintArea', attributes: { color: 'black' }, assets: [{ printArea: 'default', url: 'https://cdn.test/art.png' }] });
    expect(() => prodigiItem({ ...item, customization: { artwork_url: 'http://insecure.test/a.png' } }, { ...product, pod_design_url: null })).toThrow();
    expect(() => prodigiItem({ ...item, quantity: 0 }, product)).toThrow();
  });

  it('maps Prodigi progress to CD statuses', () => {
    expect(prodigiStatus({ status: { stage: 'InProgress', details: { inProduction: 'NotStarted' } } })).toBe('submitted');
    expect(prodigiStatus({ status: { stage: 'InProgress', details: { inProduction: 'InProgress' } } })).toBe('in_production');
    expect(prodigiStatus({ status: { stage: 'InProgress', details: { shipping: 'InProgress' } } })).toBe('shipped');
    expect(prodigiStatus({ status: { stage: 'InProgress', details: { downloadAssets: 'Error' } } })).toBe('issue');
    expect(prodigiStatus({ status: { stage: 'Complete' } })).toBe('complete');
    expect(prodigiStatus({ status: { stage: 'Cancelled' } })).toBe('cancelled');
  });

  it('keeps only safe tracking links', () => {
    const out = prodigiShipments({ shipments: [
      { carrier: { name: 'UPS' }, tracking: { number: '1Z', url: 'https://ups.test/1Z' } },
      { carrier: { name: 'X' }, tracking: { number: '', url: 'javascript:alert(1)' } },
    ] });
    expect(out).toEqual([{ carrier: 'UPS', tracking_number: '1Z', tracking_url: 'https://ups.test/1Z' }]);
  });

  it('signs callbacks per order', async () => {
    const a = await callbackToken('key-1', 'order-1');
    expect(a).toMatch(/^[0-9a-f]{64}$/);
    expect(safeEqual(a, await callbackToken('key-1', 'order-1'))).toBe(true);
    expect(safeEqual(a, await callbackToken('key-1', 'order-2'))).toBe(false);
    expect(safeEqual(a, await callbackToken('key-2', 'order-1'))).toBe(false);
  });

  it('reads the USD shipping cost for the chosen speed', () => {
    const result = { quotes: [
      { shipmentMethod: 'Budget', costSummary: { shipping: { amount: '4.50', currency: 'USD' } } },
      { shipmentMethod: 'Standard', costSummary: { shipping: { amount: '9.99', currency: 'USD' } } },
    ] };
    expect(quotedShipping(result, 'Standard')).toBe(9.99);
    expect(() => quotedShipping(result, 'Express')).toThrow();
    expect(() => quotedShipping({ quotes: [{ shipmentMethod: 'Standard', costSummary: { shipping: { amount: '5', currency: 'GBP' } } }] }, 'Standard')).toThrow();
    expect(shippingMethodOf('nonsense')).toBe('Standard');
  });
});
