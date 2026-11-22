// Prodigi calls this when an order changes (callbackUrl is set per order by prodigi-fulfill).
// The URL carries a per-order HMAC token; the body is never trusted — we re-read the order from Prodigi.
import { createClient } from 'npm:@supabase/supabase-js@2';
import { prodigiSettings, syncProdigiOrder } from '../_shared/prodigi.ts';
import { callbackToken, safeEqual } from '../_shared/prodigi-rules.ts';

Deno.serve(async (req) => {
  if (req.method !== 'POST') return new Response('Method not allowed', { status: 405 });
  try {
    const url = new URL(req.url);
    const orderId = url.searchParams.get('order') ?? '';
    const token = url.searchParams.get('token') ?? '';
    if (!/^[0-9a-f-]{36}$/i.test(orderId) || !/^[0-9a-f]{64}$/.test(token)) return new Response('Invalid callback', { status: 400 });
    const raw = await req.text();
    if (raw.length > 1000000) return new Response('Too large', { status: 413 });

    const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
    const s = await prodigiSettings(admin);
    if (!s.apiKey) return new Response('Not configured', { status: 503 });
    if (!safeEqual(await callbackToken(s.apiKey, orderId), token)) return new Response('Invalid signature', { status: 401 });

    const synced = await syncProdigiOrder(admin, orderId);
    return new Response(synced ? 'OK' : 'Ignored');
  } catch {
    console.error('Prodigi status notification failed');
    return new Response('Sync failed', { status: 500 });
  }
});
