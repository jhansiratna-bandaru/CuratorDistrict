import { describe, expect, it } from 'vitest';
import { groupPrintifyProducts, printifyOptions } from '../lib/printifyGroups';

const small = { id: 'small', title: 'Shirt — Small / Blue', pod_provider: 'printify', pod_account_id: 'shop-a', pod_external_product_id: 'shirt-1', pod_external_variant_id: '12', pod_variant_title: 'Small / Blue', platform_listings: [{ price: 23.99, in_stock: true }] };
const large = { ...small, id: 'large', title: 'Shirt — Large / Blue', pod_group_id: 'small', pod_external_variant_id: '13', pod_variant_title: 'Large / Blue', platform_listings: [{ price: 27.99, in_stock: true }] };

describe('grouped Printify imports', () => {
  it('lists one product containing all imported variants, including existing rows', () => {
    const result = groupPrintifyProducts([large, small]);
    expect(result).toHaveLength(1);
    expect(result[0].id).toBe('small');
    expect(result[0].title).toBe('Shirt');
    expect(printifyOptions(result[0]).map(v => v.productId)).toEqual(['large', 'small']);
  });
  it('keeps the selected variant original ID and exact price for checkout and fulfillment', () => {
    const result = printifyOptions(groupPrintifyProducts([small, large])[0]);
    expect(result.find(v => v.title === 'Large / Blue')).toMatchObject({ productId: 'large', price: 27.99, available: true });
    expect(result.find(v => v.title === 'Small / Blue')).toMatchObject({ productId: 'small', price: 23.99 });
  });
  it('never combines different partner products or shop accounts', () => {
    expect(groupPrintifyProducts([small, { ...large, pod_account_id: 'shop-b' }, { ...large, pod_external_product_id: 'shirt-2' }])).toHaveLength(3);
  });
  it('excludes hidden options and prevents unavailable options being purchased', () => {
    const result = printifyOptions(groupPrintifyProducts([small, { ...large, platform_listings: [{ price: 27.99, in_stock: false }] }, { ...large, id: 'hidden', is_hidden: true }])[0]);
    expect(result).toHaveLength(2);
    expect(result.find(v => v.productId === 'large')?.available).toBe(false);
  });
  it('does not duplicate variants when presentation grouping is repeated', () => {
    const result = groupPrintifyProducts(groupPrintifyProducts([small, large]));
    expect(printifyOptions(result[0])).toHaveLength(2);
  });
});