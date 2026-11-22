import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors';
import { createClient } from 'npm:@supabase/supabase-js@2';
import { z } from 'npm:zod@3';
import { importPodPage } from '../_shared/pod-import.ts';
import { canManageShopPod } from '../_shared/shop-pod.ts';

const schema = z.object({ job_id: z.string().uuid() }).strict();
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
Deno.serve(async req => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  const parsed = schema.safeParse(await req.json().catch(() => null));
  const token = z.string().uuid().safeParse(req.headers.get('x-sync-token'));
  if (!parsed.success || !token.success) return json({ error: 'Unauthorized' }, 401);
  const admin = createClient(Deno.env.get('SUPABASE_URL') ?? '', Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '');
  const { data: jobs, error } = await admin.rpc('claim_printify_sync', { _job_id: parsed.data.job_id, _token: token.data });
  const job = jobs?.[0];
  if (error || !job) return json({ error: 'Unauthorized or expired check' }, 401);
  const work = async () => {
    try {
      const { data: account } = await admin.from('shop_pod_accounts').select('*').eq('id', job.account_id).eq('provider', 'printify').eq('is_active', true).single();
      if (!account) throw new Error('Printify account disconnected');
      const { data: shop } = await admin.from('subadmin_profiles').select('is_active,store_type,allowed_pages').eq('user_id', account.owner_id).maybeSingle();
      const { data: role } = await admin.rpc('has_role', { _user_id: account.owner_id, _role: 'subadmin' });
      if (!canManageShopPod(Boolean(role), shop) || (shop?.allowed_pages?.length && !shop.allowed_pages.includes('add') && !shop.allowed_pages.includes('import'))) throw new Error('Product import access is not enabled');
      const result = await importPodPage(admin, account, job.page);
      if (result.failed) throw new Error(result.errors.join(' ') || 'Some products could not be imported. Check your Printify account and retry.');
      const { error: saveError } = await admin.from('shop_pod_accounts').update({ last_sync_imported: account.last_sync_imported + result.imported, ...(result.next_page ? {} : { last_sync_at: new Date().toISOString(), sync_started_at: null, last_sync_error: null }) }).eq('id', account.id);
      if (saveError) throw new Error('Could not save check status');
      if (result.next_page) {
        const { error: nextError } = await admin.rpc('dispatch_printify_sync', { _account_id: account.id, _page: result.next_page });
        if (nextError) throw new Error('Could not continue product check');
      }
    } catch (e) {
      const message = e instanceof Error ? e.message : 'Product check failed';
      await admin.from('shop_pod_accounts').update({ last_sync_error: message, sync_started_at: null }).eq('id', job.account_id);
    }
  };
  EdgeRuntime.waitUntil(work());
  return json({ accepted: true });
});