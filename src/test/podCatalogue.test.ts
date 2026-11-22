import { describe, expect, it } from 'vitest';
import { canBrowsePodCatalogue } from '../../supabase/functions/_shared/pod-catalogue-access';
import { isCustomizableProduct } from '../lib/customizableProduct';

describe('shop catalogue access', () => {
  const shop = { is_active: true, is_customizable: true, pod_catalogue_mode: 'all' };
  it('allows All Available only for eligible curators', () => {
    expect(canBrowsePodCatalogue(false, true, shop)).toBe(true);
    expect(canBrowsePodCatalogue(false, false, shop)).toBe(false);
  });
  it('keeps Admin - Approved Catalogue restricted', () => {
    expect(canBrowsePodCatalogue(false, true, { ...shop, pod_catalogue_mode: 'approved' })).toBe(false);
  });
  it('rejects inactive and non-customizable shops and missing profiles', () => {
    expect(canBrowsePodCatalogue(false, true, { ...shop, is_active: false })).toBe(false);
    expect(canBrowsePodCatalogue(false, true, { ...shop, is_customizable: false })).toBe(false);
    expect(canBrowsePodCatalogue(false, true, null)).toBe(false);
  });
  it('preserves main admin catalogue access', () => {
    expect(canBrowsePodCatalogue(true, false, null)).toBe(true);
  });
});

describe('customizable products', () => {
  const product = { allowCustomDesign: false, printifyEnabled: false, podProvider: null };
  it('includes shopper-upload products', () => {
    expect(isCustomizableProduct({ ...product, allowCustomDesign: true })).toBe(true);
  });
  it('includes both print partners and legacy Printify items', () => {
    expect(isCustomizableProduct({ ...product, podProvider: 'printify' })).toBe(true);
    expect(isCustomizableProduct({ ...product, podProvider: 'printful' })).toBe(true);
    expect(isCustomizableProduct({ ...product, printifyEnabled: true })).toBe(true);
  });
  it('excludes ordinary products', () => {
    expect(isCustomizableProduct(product)).toBe(false);
  });
});