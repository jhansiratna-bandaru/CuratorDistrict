import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors';
import { createClient } from 'npm:@supabase/supabase-js@2';
import { z } from 'npm:zod@3.25.76';
import { luluToken, luluRequest, syncLulu } from '../_shared/lulu.ts';
import { bookLine, canFulfillBook } from '../_shared/lulu-rules.ts';
import { enforceMaintenance } from '../_shared/maintenance.ts';
const Body = z.object({ action: z.enum(['status','test','enable_tracking','test_tracking','save_settings','save_book','submit_order','auto_submit','sync']), order_id: z.string().uuid().optional(), product_id: z.string().uuid().optional(), interior_path: z.string().max(1000).optional(), cover_path: z.string().max(1000).optional(), pod_package_id: z.string().regex(/^[A-Za-z0-9.]+$/).max(100).optional(), mode: z.enum(['manual','auto']).optional(), shipping_level: z.enum(['MAIL','PRIORITY_MAIL','GROUND_HD','GROUND_BUS','GROUND','EXPEDITED']).optional(), contact_email: z.string().email().optional() });
Deno.serve(async req => {
  const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return json({ error: 'Method not allowed' },405);
  const restricted = await enforceMaintenance(req); if (restricted) return restricted;
  try {
    const service = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY'), url = Deno.env.get('SUPABASE_URL');
    if (!service || !url) throw new Error('Book fulfillment is unavailable');
    const admin = createClient(url, service);
    const auth = req.headers.get('Authorization')?.replace(/^Bearer\s+/i,'') ?? '';
    const internal = auth === service;
    const { data: userData } = internal ? { data: { user: null } } : await admin.auth.getUser(auth);
    const userId = userData?.user?.id;
    const { data: isAdmin } = userId ? await admin.rpc('has_role',{ _user_id: userId, _role:'admin' }) : { data:false };
    if (!internal && !userId) return json({ error:'Sign in required' },401);
    const parsed = Body.safeParse(await req.json().catch(() => null));
    if (!parsed.success) return json({ error:'Invalid Lulu request' },400);
    const b = parsed.data;
    const { data: setting } = await admin.from('admin_settings').select('value').eq('key','lulu_settings').maybeSingle();
    const config = setting?.value ? JSON.parse(setting.value) : { mode:'manual', shipping_level:'GROUND', contact_email:'' };
    if (b.action === 'status') {
      if (!isAdmin) return json({ error:'Admins only' },403);
      return json({ configured:Boolean(Deno.env.get('LULU_CLIENT_KEY') && Deno.env.get('LULU_CLIENT_SECRET')), environment:'production', ...config });
    }
    if (['test','enable_tracking','test_tracking','save_settings'].includes(b.action)) {
      if (!isAdmin) return json({ error:'Admins only' },403);
      if (b.action === 'save_settings') {
        if (!b.mode || !b.shipping_level || !b.contact_email) return json({ error:'Contact email, shipping service and submission mode are required' },400);
        const { error } = await admin.from('admin_settings').upsert({ key:'lulu_settings',value:JSON.stringify({ mode:b.mode,shipping_level:b.shipping_level,contact_email:b.contact_email }) },{ onConflict:'key' });
        if (error) throw new Error('Could not save Lulu settings');
        return json({ ok:true });
      }
      const token = await luluToken();
      if (b.action === 'test') { await luluRequest(token,'/print-jobs/?limit=1'); return json({ ok:true, environment:'production' }); }
      const target = `${url}/functions/v1/lulu-webhook`;
      const hooks = await luluRequest(token,'/webhooks/');
      const existing = (hooks.results ?? hooks ?? []).find((h: any) => h.url === target);
      if (b.action === 'test_tracking') {
        if (!existing) return json({ error:'Connect automatic tracking first' },400);
        const result = await luluRequest(token,`/webhooks/${existing.id}/test-submission/PRINT_JOB_STATUS_CHANGED/`,{ method:'POST',body:'{}' });
        return json({ ok:true, result });
      }
      if (existing) await luluRequest(token,`/webhooks/${existing.id}/`,{ method:'PATCH',body:JSON.stringify({ is_active:true, topics:['PRINT_JOB_STATUS_CHANGED'] }) });
      else await luluRequest(token,'/webhooks/',{ method:'POST',body:JSON.stringify({ url:target,topics:['PRINT_JOB_STATUS_CHANGED'] }) });
      return json({ ok:true, tracking_enabled:true });
    }
    if (b.action === 'save_book') {
      if (!b.product_id || !b.interior_path || !b.cover_path || !b.pod_package_id || !userId) return json({ error:'Choose a book, both PDFs and a Lulu package ID' },400);
      const { data: p } = await admin.from('products').select('id,owner_id,store_type,pod_account_id').eq('id',b.product_id).maybeSingle();
      const { data: shop } = await admin.from('subadmin_profiles').select('is_active,store_type').eq('user_id',userId).maybeSingle();
      const { data: subadmin } = await admin.rpc('has_role',{ _user_id:userId,_role:'subadmin' });
      if (!p || p.store_type !== 'own' || p.pod_account_id || (!isAdmin && (p.owner_id !== userId || !subadmin || !shop?.is_active || shop.store_type !== 'own'))) return json({ error:'Choose an own-shop book you can manage, not an imported partner product' },403);
      for (const path of [b.interior_path,b.cover_path]) {
        if (!path.startsWith(`${userId}/`) || path.includes('..') || !path.endsWith('.pdf')) return json({ error:'Upload your book PDFs first' },400);
        const { data: file, error } = await admin.storage.from('book-print-files').download(path);
        if (error || !file || await file.slice(0,5).text() !== '%PDF-') return json({ error:'A valid uploaded PDF is required' },400);
      }
      const { error } = await admin.from('book_print_specs').upsert({ product_id:p.id,owner_id:p.owner_id,interior_path:b.interior_path,cover_path:b.cover_path,pod_package_id:b.pod_package_id });
      if (error) throw new Error('Could not save print files');
      const { error: pe } = await admin.from('products').update({ pod_provider:'lulu',printify_enabled:false,allow_custom_design:false }).eq('id',p.id);
      if (pe) throw new Error('Could not enable book fulfillment');
      return json({ ok:true });
    }
    if (!b.order_id) return json({ error:'Order required' },400);
    const { data: order } = await admin.from('orders').select('*,order_items(*)').eq('id',b.order_id).maybeSingle();
    if (!order || (!internal && !isAdmin && order.owner_id !== userId)) return json({ error:'Order access denied' },403);
    if (!canFulfillBook(order)) return json({ error:'Book printing requires a verified Stripe payment and a non-cancelled US order' },403);
    const items = order.order_items.filter((i: any) => i.customization?.pod === 'lulu');
    if (!items.length) return json({ ok:true,skipped:true });
    if (b.action === 'auto_submit' && !internal) return json({ error:'Internal fulfillment only' },403);
    if (b.action === 'auto_submit' && config.mode !== 'auto') return json({ ok:true,skipped:true });
    const token = await luluToken();
    const { data: saved } = await admin.from('lulu_fulfillments').select('*').eq('order_id',order.id).maybeSingle();
    if (saved?.job_id) return json(await syncLulu(admin,token,order.id,saved.job_id));
    if (b.action === 'sync') {
      const jobs = await luluRequest(token,`/print-jobs/?search=${encodeURIComponent(order.id)}&limit=100`);
      const job = (jobs.results ?? []).find((j: any) => j.external_id === order.id);
      if (job && saved) return json(await syncLulu(admin,token,order.id,String(job.id)));
      return json({ error:'No Lulu job found. An uncertain submission must be checked in Lulu before retrying.' },409);
    }
    if (saved) return json({ error:'This book order is already being submitted or needs reconciliation. Refresh Lulu tracking; do not create a second job.' },409);
    if (!config.contact_email) return json({ error:'Save a Lulu order-contact email in Print on Demand first' },400);
    const lineItems = [];
    for (const item of items) {
      const spec = item.customization?.lulu_book;
      if (!spec?.interior_path || !spec?.cover_path) return json({ error:'This order has no book-file snapshot; configure the book before checkout' },400);
      const signed = await Promise.all([spec.interior_path,spec.cover_path].map(path => admin.storage.from('book-print-files').createSignedUrl(path,604800)));
      if (signed.some(r => r.error || !r.data?.signedUrl)) throw new Error('Could not make book files available to Lulu');
      lineItems.push(bookLine(item,signed[0].data?.signedUrl ?? '',signed[1].data?.signedUrl ?? ''));
    }
    // Unique order lock remains on uncertain failures; never blindly retry a chargeable job.
    const { error: lock } = await admin.from('lulu_fulfillments').insert({ order_id:order.id });
    if (lock) return json({ error:'Book submission is already in progress' },409);
    try {
      const job = await luluRequest(token,'/print-jobs/',{ method:'POST',body:JSON.stringify({ external_id:order.id,contact_email:config.contact_email,shipping_level:config.shipping_level || 'GROUND',line_items:lineItems,shipping_address:{ name:order.customer_name,street1:order.address_line1,street2:order.address_line2 || '',city:order.city,state_code:order.state,country_code:'US',postcode:order.postal_code,phone_number:order.customer_phone } }) });
      if (!job.id) throw new Error('Lulu did not return a print job ID; reconcile before retrying');
      const { error } = await admin.from('lulu_fulfillments').update({ job_id:String(job.id),status:job.status?.name || 'CREATED',updated_at:new Date().toISOString() }).eq('order_id',order.id);
      if (error) throw new Error('Lulu created a job but CD could not save it; reconcile before retrying');
      return json(await syncLulu(admin,token,order.id,String(job.id)));
    } catch (e) {
      const message = e instanceof Error ? e.message : 'Lulu submission failed';
      await admin.from('lulu_fulfillments').update({ last_error:message,updated_at:new Date().toISOString() }).eq('order_id',order.id);
      throw e;
    }
  } catch (e) {
    console.error('Lulu operation failed',e instanceof Error ? e.name : 'UnknownError');
    return json({ error:e instanceof Error ? e.message : 'Lulu is unavailable' },400);
  }
});