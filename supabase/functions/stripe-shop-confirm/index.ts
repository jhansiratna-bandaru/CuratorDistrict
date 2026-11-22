import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors';
import { z } from 'npm:zod@3.25.76';
import { stripeClients, confirmStripeOrder } from '../_shared/stripe-orders.ts';
import { enforceMaintenance } from '../_shared/maintenance.ts';
import { identifyCaller } from '../_shared/caller.ts';
Deno.serve(async req => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
  const restricted = await enforceMaintenance(req); if (restricted) return restricted;
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405);
  try {
    const parsed = z.object({ session_id: z.string().regex(/^cs_(test_|live_)?[A-Za-z0-9]+$/).max(300) }).safeParse(await req.json().catch(() => null));
    if (!parsed.success) return json({ error: 'Invalid payment session' }, 400);
    const { stripe, admin } = stripeClients();
    const caller = await identifyCaller(req);
    // Re-sending print jobs for an already-paid order is limited to admins and the shop owner.
    return json(await confirmStripeOrder(stripe, admin, parsed.data.session_id, {
      canRetryFulfillment: (order) => caller.isAdmin || (!!caller.userId && caller.userId === order.owner_id),
    }));
  } catch { console.error('Stripe payment confirmation failed'); return json({ error: 'Payment could not be verified. Please check again or contact the shop.' }, 400); }
});