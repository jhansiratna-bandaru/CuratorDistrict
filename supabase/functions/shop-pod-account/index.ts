import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors';
import { createClient } from 'npm:@supabase/supabase-js@2';
import { z } from 'npm:zod@3';
import { enforceMaintenance } from '../_shared/maintenance.ts';
import { canManageShopPod, encryptPodToken, podRequest } from '../_shared/shop-pod.ts';
import { importPodPage } from '../_shared/pod-import.ts';
const bodySchema = z.object({ action: z.enum(['status','test','connect','disconnect','mode','import','check','daily']), provider: z.enum(['printify','printful']), token: z.string().trim().min(1).max(16000).optional(), shop_id: z.string().regex(/^\d+$/).max(30).optional(), mode: z.enum(['draft','auto']).optional(), enabled: z.boolean().optional(), page: z.number().int().min(1).max(100000).optional() }).strict();
const json = (data: unknown, status = 200) => new Response(JSON.stringify(data), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
Deno.serve(async req => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  const restricted = await enforceMaintenance(req); if (restricted) return restricted;
  try {
    const admin = createClient(Deno.env.get('SUPABASE_URL') ?? '', Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '');
    const auth = req.headers.get('Authorization')?.replace(/^Bearer\s+/i, '') ?? '';
    const { data: userData } = await admin.auth.getUser(auth);
    const userId = userData.user?.id; if (!userId) return json({ error: 'Sign in required' }, 401);
    const { data: shop } = await admin.from('subadmin_profiles').select('is_active, store_type, allowed_pages').eq('user_id', userId).maybeSingle();
    const { data: role } = await admin.rpc('has_role', { _user_id: userId, _role: 'subadmin' });
    const parsed = bodySchema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) return json({ error: 'Invalid print account request' }, 400);
    const { action, provider } = parsed.data;
    if (!canManageShopPod(Boolean(role), shop)) {
      if (action === 'status' && role && shop?.is_active) return json({ connected: false, shop_name: '', mode: 'draft', eligible: false });
      return json({ error: 'An active own-product shop is required. Ask the administrator to enable own-product sales for your shop.' }, 403);
    }
    const { data: account, error: ae } = await admin.from('shop_pod_accounts').select('*').eq('owner_id', userId).eq('provider', provider).maybeSingle();
    if (ae) throw new Error('Could not read print account');
    if (action === 'status') return json({ connected: Boolean(account?.is_active), shop_name: account?.shop_name ?? '', mode: account?.fulfillment_mode ?? 'draft', daily_sync_enabled: account?.daily_sync_enabled ?? true, last_sync_at: account?.last_sync_at ?? null, last_sync_error: account?.last_sync_error ?? null, last_sync_imported: account?.last_sync_imported ?? 0, sync_started_at: account?.sync_started_at ?? null });
    if (action === 'test' || action === 'connect') {
      const token = parsed.data.token; if (!token) return json({ error: 'Enter your access token' }, 400);
      const response = await podRequest(provider, token, '', provider === 'printify' ? '/shops.json' : '/stores');
      const stores = provider === 'printify' ? response : response.result;
      if (!Array.isArray(stores)) throw new Error('Could not read stores from print partner');
      const shops = stores.map((s: any) => ({ id: String(s.id), name: String(s.title || s.name || s.id) }));
      if (action === 'test') return json({ shops });
      const selected = shops.find(s => s.id === parsed.data.shop_id);
      if (!selected) return json({ error: 'Select a store belonging to this account' }, 400);
      if (account && account.external_shop_id !== selected.id) return json({ error: 'This connection already belongs to another store. Use the original store so existing orders remain fulfillable.' }, 409);
      const { error } = await admin.from('shop_pod_accounts').upsert({ owner_id: userId, provider, external_shop_id: selected.id, shop_name: selected.name, token_ciphertext: await encryptPodToken(token), is_active: true, fulfillment_mode: parsed.data.mode ?? 'draft', updated_at: new Date().toISOString() }, { onConflict: 'owner_id,provider' });
      if (error) throw new Error('Could not save print account');
      return json({ ok: true });
    }
    if (!account) return json({ error: 'Connect your print account first' }, 400);
    if (action === 'disconnect' || action === 'mode') {
      if (action === 'mode' && !parsed.data.mode) return json({ error: 'Choose an order submission mode' }, 400);
      const { error } = await admin.from('shop_pod_accounts').update(action === 'disconnect' ? { is_active: false } : { fulfillment_mode: parsed.data.mode }).eq('id', account.id).eq('owner_id', userId);
      if (error) throw new Error('Could not update connection'); return json({ ok: true });
    }
    if (!account.is_active) return json({ error: 'Reconnect your print account first' }, 400);
    if (shop?.allowed_pages?.length && !shop.allowed_pages.includes('add') && !shop.allowed_pages.includes('import')) return json({ error: 'Product importing is not enabled for your shop' }, 403);
    if (action === 'daily' || action === 'check') {
      if (provider !== 'printify') return json({ error: 'Daily checks are available for Printify only' }, 400);
      if (action === 'daily') {
        if (typeof parsed.data.enabled !== 'boolean') return json({ error: 'Choose daily check on or off' }, 400);
        const { error } = await admin.from('shop_pod_accounts').update({ daily_sync_enabled: parsed.data.enabled }).eq('id', account.id);
        if (error) throw new Error('Could not save daily check');
        return json({ ok: true });
      }
      if (account.sync_started_at && Date.now() - Date.parse(account.sync_started_at) < 15 * 60 * 1000) return json({ error: 'A check is already running. Refresh the status shortly.' }, 409);
      // Manual checks work even when the recurring daily check is switched off.
      const { error } = await admin.from('shop_pod_accounts').update({ sync_started_at: new Date().toISOString(), last_sync_imported: 0, last_sync_error: null }).eq('id', account.id);
      if (error) throw new Error('Could not start product check');
      const { error: dispatchError } = await admin.rpc('dispatch_printify_sync', { _account_id: account.id, _page: 1 });
      if (dispatchError) { await admin.from('shop_pod_accounts').update({ sync_started_at: null }).eq('id', account.id); throw new Error('Could not schedule product check'); }
      return json({ ok: true, queued: true });
    }
    return json(await importPodPage(admin, account, parsed.data.page ?? 1));
  } catch (e) { return json({ error: e instanceof Error ? e.message : 'Print account request failed' }, 400); }
});
