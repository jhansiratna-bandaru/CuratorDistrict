import { describe, it, expect } from 'vitest';
import { canManageShopPod, canSubmitPodOrder, importedVariants, resolveOrderPodSettings } from '../../supabase/functions/_shared/shop-pod';

describe('shop-owned print accounts', () => {
  it('only permits active own-store subadmins', () => {
    const shop = { is_active: true, store_type: 'own' };
    expect(canManageShopPod(true,shop)).toBe(true);
    expect(canManageShopPod(false,shop)).toBe(false);
    expect(canManageShopPod(true,{ ...shop,is_active: false })).toBe(false);
    expect(canManageShopPod(true,{ ...shop,store_type: 'affiliate' })).toBe(false);
  });
  it('retains each Printify enabled variant and its exact selling price', () => {
    expect(importedVariants('printify',{ variants: [{ id: 12,title: 'Small',price: 2399,is_enabled: true },{ id: 13,title: 'Large',price: 2799,is_enabled: true },{ id: 14,price: 100,is_enabled: false }] })).toEqual([{ id: '12',title: 'Small',price: 23.99,currency: 'USD' },{ id: '13',title: 'Large',price: 27.99,currency: 'USD' }]);
  });
  it('uses Printful sync IDs, not catalogue IDs, and skips unsynced variants', () => {
    expect(importedVariants('printful',{ sync_variants: [{ id: 88,variant_id: 999,name: 'Blue',retail_price: '19.95',currency: 'USD',synced: true },{ id: 89,synced: false }] })).toEqual([{ id: '88',title: 'Blue',price: 19.95,currency: 'USD' }]);
  });
  it('prevents another shop from submitting an order', () => {
    const order = { owner_id: 'shop-a',user_id: 'buyer-a',payment_method: 'online',payment_status: 'paid',status: 'confirmed' };
    expect(canSubmitPodOrder({ internal: false,isAdmin: false,userId: 'shop-b' },order,true)).toBe(false);
    expect(canSubmitPodOrder({ internal: false,isAdmin: false,userId: 'shop-a' },order,false)).toBe(true);
  });
  it('does not automatically print unpaid online orders', () => {
    const who = { internal: true,isAdmin: true,userId: null };
    const order = { owner_id: 'shop-a',user_id: null,payment_method: 'online',payment_status: 'pending',status: 'pending' };
    expect(canSubmitPodOrder(who,order,true)).toBe(false);
    expect(canSubmitPodOrder(who,{ ...order,payment_status: 'paid' },true)).toBe(true);
    expect(canSubmitPodOrder(who,{ ...order,payment_method: 'cod' },true)).toBe(false);
    expect(canSubmitPodOrder(who,order,false)).toBe(false);
    expect(canSubmitPodOrder(who,{ ...order,payment_status: 'paid',payment_method: 'cod' },false)).toBe(false);
  });
  it('never falls back to a platform account for a disconnected shop connection', async () => {
    let fallbackCalled = false;
    const db = { from: (table: string) => {
      const result = { data: table === 'orders' ? { owner_id: 'shop-a',order_items: [{ product_id: 'product-a' }] } : table === 'products' ? [{ owner_id: 'shop-a',pod_provider: 'printful',pod_account_id: 'account-a' }] : table === 'subadmin_profiles' ? { is_active: true } : null, error: null };
      const query: any = { select: () => query,eq: () => query,in: () => Promise.resolve(result),maybeSingle: () => Promise.resolve(result) };
      return query;
    } };
    await expect(resolveOrderPodSettings(db,'order-a','printful',async () => { fallbackCalled = true; return {}; })).rejects.toThrow('disconnected');
    expect(fallbackCalled).toBe(false);
  });
});