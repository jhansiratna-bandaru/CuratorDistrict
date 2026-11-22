import { afterEach, describe, expect, it, vi } from 'vitest';
import { importPodPage } from '../../supabase/functions/_shared/pod-import';
import { decryptPodToken, podRequest } from '../../supabase/functions/_shared/shop-pod';
vi.mock('../../supabase/functions/_shared/shop-pod', async importOriginal => {
  const actual = await importOriginal<typeof import('../../supabase/functions/_shared/shop-pod')>();
  return { ...actual, decryptPodToken: vi.fn(), podRequest: vi.fn() };
});
afterEach(() => vi.clearAllMocks());
function fixture() {
  const rows: any[] = []; const listings: any[] = [];
  const db = { from(table: string) {
    let filters: Record<string, unknown> = {}; let pending: any;
    const query: any = {
      select: () => query, eq: (key: string, value: unknown) => { filters[key] = value; return query; },
      insert: (value: any) => { pending = value; return query; },
      maybeSingle: async () => ({ data: table === 'platforms' ? { id: 'own' } : rows.find(row => Object.entries(filters).every(([key, value]) => row[key] === value)) ?? null, error: null }),
      single: async () => { const saved = { ...pending, id: String(rows.length + 1) }; rows.push(saved); return { data: saved, error: null }; },
      then: (resolve: any) => { if (table === 'platform_listings') listings.push(pending); resolve({ error: null }); },
    }; return query;
  } };
  vi.mocked(decryptPodToken).mockResolvedValue('private-token');
  vi.mocked(podRequest).mockImplementation(async (_provider, _token, _shop, path) => path.includes('products.json?') ? { data: [{ id: 'partner-product' }], last_page: 1 } : { title: 'Pillow', images: [{ src: 'image' }], variants: [{ id: 12, title: 'Small', price: 1753, is_enabled: true }, { id: 13, title: 'Large', price: 3823, is_enabled: true }] });
  return { db, rows, listings, account: { id: 'account-a', owner_id: 'shop-a', provider: 'printify', token_ciphertext: 'encrypted', external_shop_id: '123' } };
}
describe('incremental Printify import', () => {
  it('adds only new variants and leaves existing rows and prices untouched on repeat checks', async () => {
    const { db, rows, listings, account } = fixture();
    expect((await importPodPage(db, account, 1)).imported).toBe(2);
    expect(listings.map(row => row.price)).toEqual([17.53, 38.23]);
    rows[0].title = 'Curator edited title';
    expect((await importPodPage(db, account, 1)).imported).toBe(0);
    expect(rows).toHaveLength(2);
    expect(rows[0].title).toBe('Curator edited title');
    expect(listings).toHaveLength(2);
  });
  it('does not confuse the same partner product in two shop accounts', async () => {
    const { db, rows, account } = fixture();
    await importPodPage(db, account, 1);
    expect((await importPodPage(db, { ...account, id: 'account-b', owner_id: 'shop-b' }, 1)).imported).toBe(2);
    expect(rows.filter(row => row.owner_id === 'shop-b').map(row => row.pod_account_id)).toEqual(['account-b', 'account-b']);
  });
  it('continues to the next partner page instead of stopping at an existing product', async () => {
    const { db, account } = fixture();
    vi.mocked(podRequest).mockResolvedValueOnce({ data: [], last_page: 3 });
    expect((await importPodPage(db, account, 2)).next_page).toBe(3);
  });
});