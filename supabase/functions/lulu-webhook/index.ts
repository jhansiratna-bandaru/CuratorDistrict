import { createClient } from 'npm:@supabase/supabase-js@2';
import { luluToken, syncLulu } from '../_shared/lulu.ts';
Deno.serve(async req => {
  if (req.method !== 'POST') return new Response('Method not allowed',{ status:405 });
  try {
    const secret = Deno.env.get('LULU_CLIENT_SECRET'), url = Deno.env.get('SUPABASE_URL'), service = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
    if (!secret || !url || !service) return new Response('Not configured',{ status:503 });
    const raw = await req.text();
    if (raw.length > 1000000) return new Response('Too large',{ status:413 });
    const key = await crypto.subtle.importKey('raw',new TextEncoder().encode(secret),{ name:'HMAC',hash:'SHA-256' },false,['sign']);
    const digest = new Uint8Array(await crypto.subtle.sign('HMAC',key,new TextEncoder().encode(raw)));
    const expected = btoa(String.fromCharCode(...digest));
    const actual = req.headers.get('Lulu-HMAC-SHA256') ?? '';
    let difference = expected.length ^ actual.length;
    for (let i=0;i<expected.length;i++) difference |= expected.charCodeAt(i) ^ (actual.charCodeAt(i) || 0);
    if (difference !== 0) return new Response('Invalid signature',{ status:401 });
    const body = JSON.parse(raw);
    if (body.topic !== 'PRINT_JOB_STATUS_CHANGED') return new Response('Ignored');
    const jobId = String(body.data?.print_job_id ?? body.data?.id ?? '');
    if (!/^\d+$/.test(jobId)) return new Response('Invalid job',{ status:400 });
    const admin = createClient(url,service);
    const { data: row } = await admin.from('lulu_fulfillments').select('order_id').eq('job_id',jobId).maybeSingle();
    if (!row) return new Response('Ignored');
    // Retrieve authoritative status; never trust incoming tracking/status fields.
    await syncLulu(admin,await luluToken(),row.order_id,jobId);
    return new Response('OK');
  } catch { console.error('Lulu tracking notification failed'); return new Response('Tracking sync failed',{ status:500 }); }
});