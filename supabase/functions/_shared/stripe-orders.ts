import Stripe from 'https://esm.sh/stripe@18.5.0';
import { createClient } from 'npm:@supabase/supabase-js@2';

export function stripeClients() {
  const key = Deno.env.get('STRIPE_SECRET_KEY');
  const url = Deno.env.get('SUPABASE_URL');
  const service = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!key || !url || !service) throw new Error('Stripe payments are not configured. Contact the administrator.');
  return { stripe: new Stripe(key, { apiVersion: '2025-08-27.basil' }), admin: createClient(url, service) };
}

export async function fulfillPaidOrder(orderId: string) {
  const outcomes = await Promise.all(['printify', 'printful', 'lulu', 'prodigi'].map(async provider => {
    try {
      const result = await fetch(`${Deno.env.get('SUPABASE_URL')}/functions/v1/${provider}-fulfill`, {
        method: 'POST', signal: AbortSignal.timeout(15000),
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')}` },
        body: JSON.stringify({ action: 'auto_submit', order_id: orderId }),
      });
      if (!result.ok) console.error('Paid order print submission failed', provider, result.status);
      return result.ok;
    } catch { console.error('Paid order print submission unavailable', provider); return false; }
  }));
  return outcomes.every(Boolean);
}

export async function confirmStripeOrder(
  stripe: Stripe,
  admin: any,
  sessionId: string,
  opts: { canRetryFulfillment?: (order: { owner_id: string | null }) => boolean } = {},
) {
  const session = await stripe.checkout.sessions.retrieve(sessionId);
  const { data: order, error } = await admin.from('orders').select('*').eq('stripe_checkout_session_id', sessionId).maybeSingle();
  if (error || !order || session.metadata?.order_id !== order.id || session.currency !== 'usd' || session.mode !== 'payment') throw new Error('Payment does not match this order.');
  if (session.payment_status !== 'paid') return { paid: false, order_number: order.order_number };
  const expected = Math.round((Number(order.subtotal) + Number(order.shipping_fee) - Number(order.discount ?? 0)) * 100);
  const tax = session.total_details?.amount_tax ?? 0;
  if (session.amount_total !== expected + tax) throw new Error('Payment amount does not match this order.');
  // Only the request that moves the order from unpaid to paid triggers print
  // fulfillment, so replaying the same session id cannot resubmit jobs.
  const { data: transitioned, error: updateError } = await admin.from('orders').update({
    payment_status: 'paid', payment_method: 'online', status: order.status === 'pending' ? 'confirmed' : order.status,
    stripe_payment_intent_id: typeof session.payment_intent === 'string' ? session.payment_intent : session.payment_intent?.id,
    tax: tax / 100, total: (session.amount_total ?? 0) / 100,
  }).eq('id', order.id).neq('payment_status', 'paid').select('id');
  if (updateError) throw new Error('Payment received, but order confirmation could not be saved. Please check again.');
  const firstConfirmation = Array.isArray(transitioned) && transitioned.length > 0;
  // Count a promo use only once, when the order first becomes paid.
  if (firstConfirmation && order.promo_code) await admin.rpc('redeem_promo_code', { _code: order.promo_code });
  const mayRetry = !firstConfirmation && Boolean(opts.canRetryFulfillment?.(order));
  // Providers keep their existing draft/automatic mode and per-order duplicate protection.
  const fulfillmentOk = order.status === 'cancelled' || (!firstConfirmation && !mayRetry) ? true : await fulfillPaidOrder(order.id);
  return { paid: true, order_number: order.order_number, total: (session.amount_total ?? 0) / 100, fulfillment_pending: !fulfillmentOk };
}
