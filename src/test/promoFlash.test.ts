import { describe, it, expect } from 'vitest';
import { activeFlashPrice, flashOptionPrice, promoDiscount, allocateDiscount } from '../../supabase/functions/_shared/shop-checkout-rules';

const now = Date.parse('2026-11-22T12:00:00Z');
const sale = { sale_price: 15, starts_at: '2026-11-22T00:00:00Z', ends_at: '2026-11-23T00:00:00Z', is_active: true };
const promo = { code: 'SAVE10', discount_type: 'percent', amount: 10, min_spend: 20, max_uses: 5, used_count: 0, is_active: true, starts_at: '2026-11-01T00:00:00Z', ends_at: '2026-12-01T00:00:00Z' };

describe('flash sales', () => {
  it('charges the sale price while the sale is live', () => { expect(activeFlashPrice(20, sale, now)).toBe(15); });
  it('ignores sales before start, after end, or switched off', () => {
    expect(activeFlashPrice(20, sale, Date.parse('2026-11-21T23:00:00Z'))).toBeNull();
    expect(activeFlashPrice(20, sale, Date.parse('2026-11-23T00:00:00Z'))).toBeNull();
    expect(activeFlashPrice(20, { ...sale, is_active: false }, now)).toBeNull();
  });
  it('never raises the price', () => { expect(activeFlashPrice(12, sale, now)).toBeNull(); });
});

describe('promo codes', () => {
  it('takes a percentage off the subtotal', () => { expect(promoDiscount(promo, 50, now)).toEqual({ discount: 5 }); });
  it('takes a fixed amount off', () => { expect(promoDiscount({ ...promo, discount_type: 'fixed', amount: 7 }, 50, now)).toEqual({ discount: 7 }); });
  it('enforces minimum spend', () => { expect(promoDiscount(promo, 19.99, now)).toHaveProperty('error'); });
  it('rejects expired, used-up and inactive codes', () => {
    expect(promoDiscount(promo, 50, Date.parse('2026-12-01T00:00:00Z'))).toHaveProperty('error');
    expect(promoDiscount({ ...promo, used_count: 5 }, 50, now)).toHaveProperty('error');
    expect(promoDiscount({ ...promo, is_active: false }, 50, now)).toHaveProperty('error');
    expect(promoDiscount(null, 50, now)).toHaveProperty('error');
  });
  it('leaves at least 50 cents to pay on products', () => {
    expect(promoDiscount({ ...promo, discount_type: 'fixed', amount: 100, min_spend: 0 }, 30, now)).toEqual({ discount: 29.5 });
  });
  it('splits the discount across lines exactly', () => {
    const parts = allocateDiscount([1000, 2000, 333], 501);
    expect(parts.reduce((a, b) => a + b, 0)).toBe(501);
    expect(parts[1]).toBeGreaterThan(parts[0]);
  });
});

describe('flash sales on products with options', () => {
  it('takes the same amount off every option', () => {
    // Group "From" $39.99 on sale for $29.99 → $10 off each option.
    expect(flashOptionPrice(39.99, 39.99, { ...sale, sale_price: 29.99 }, now)).toBe(29.99);
    expect(flashOptionPrice(54.99, 39.99, { ...sale, sale_price: 29.99 }, now)).toBe(44.99);
  });
  it('does nothing when the sale is not live', () => {
    expect(flashOptionPrice(54.99, 39.99, { ...sale, sale_price: 29.99, is_active: false }, now)).toBeNull();
  });
});
