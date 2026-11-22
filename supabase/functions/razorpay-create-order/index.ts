import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors';
import { createClient } from 'npm:@supabase/supabase-js@2';
import { enforceMaintenance } from '../_shared/maintenance.ts';

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  return new Response(JSON.stringify({ error: 'Razorpay checkout has been retired. Please use Stripe checkout.' }), { status: 410, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
  const restricted = await enforceMaintenance(req);
  if (restricted) return restricted;

  const json = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      status,
    });

  try {
    const keyId = Deno.env.get('RAZORPAY_KEY_ID');
    const keySecret = Deno.env.get('RAZORPAY_KEY_SECRET');
    if (!keyId || !keySecret) return json({ error: 'Razorpay is not configured' }, 500);

    const body = await req.json().catch(() => null);
    const orderId = typeof body?.order_id === 'string' ? body.order_id.trim() : '';
    if (!/^[0-9a-f-]{36}$/i.test(orderId)) return json({ error: 'A valid order_id is required' }, 400);

    const supabase = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
    );

    const { data: order, error } = await supabase
      .from('orders')
      .select('id, order_number, total, currency, customer_name, customer_email, customer_phone, payment_status')
      .eq('id', orderId)
      .maybeSingle();

    if (error) return json({ error: error.message }, 500);
    if (!order) return json({ error: 'Order not found' }, 404);
    if (order.payment_status === 'paid') return json({ error: 'Order is already paid' }, 400);

    const currency = (order.currency || 'INR').toUpperCase();
    const amount = Math.round(Number(order.total) * 100);
    if (!Number.isFinite(amount) || amount < 100) return json({ error: 'Order amount is too small to charge' }, 400);

    const rzpRes = await fetch('https://api.razorpay.com/v1/orders', {
      method: 'POST',
      headers: {
        Authorization: `Basic ${btoa(`${keyId}:${keySecret}`)}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        amount,
        currency,
        receipt: order.order_number,
        notes: { order_id: order.id, order_number: order.order_number },
      }),
    });

    const rzp = await rzpRes.json();
    if (!rzpRes.ok) {
      console.error('razorpay order error', rzp);
      return json({ error: rzp?.error?.description || 'Could not start the payment' }, 502);
    }

    await supabase
      .from('orders')
      .update({ razorpay_order_id: rzp.id, payment_status: 'pending' })
      .eq('id', order.id);

    return json({
      key_id: keyId,
      razorpay_order_id: rzp.id,
      amount,
      currency,
      order_number: order.order_number,
      prefill: {
        name: order.customer_name ?? '',
        email: order.customer_email ?? '',
        contact: order.customer_phone ?? '',
      },
    });
  } catch (e) {
    console.error(e);
    return json({ error: 'Unexpected error starting the payment' }, 500);
  }
});
