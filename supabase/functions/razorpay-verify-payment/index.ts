import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors';
import { createClient } from 'npm:@supabase/supabase-js@2';
import { enforceMaintenance } from '../_shared/maintenance.ts';

const hmacSha256Hex = async (secret: string, message: string) => {
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const sig = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(message));
  return Array.from(new Uint8Array(sig))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
};

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  return new Response(JSON.stringify({ error: 'Razorpay verification has been retired. Please contact the administrator for historical payments.' }), { status: 410, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
  const restricted = await enforceMaintenance(req);
  if (restricted) return restricted;

  const json = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      status,
    });

  try {
    const keySecret = Deno.env.get('RAZORPAY_KEY_SECRET');
    if (!keySecret) return json({ error: 'Razorpay is not configured' }, 500);

    const body = await req.json().catch(() => null);
    const orderId = typeof body?.order_id === 'string' ? body.order_id.trim() : '';
    const rzpOrderId = typeof body?.razorpay_order_id === 'string' ? body.razorpay_order_id.trim() : '';
    const rzpPaymentId = typeof body?.razorpay_payment_id === 'string' ? body.razorpay_payment_id.trim() : '';
    const signature = typeof body?.razorpay_signature === 'string' ? body.razorpay_signature.trim() : '';

    if (!/^[0-9a-f-]{36}$/i.test(orderId) || !rzpOrderId || !rzpPaymentId || !signature) {
      return json({ error: 'Missing or invalid payment details' }, 400);
    }

    const expected = await hmacSha256Hex(keySecret, `${rzpOrderId}|${rzpPaymentId}`);
    if (expected !== signature.toLowerCase()) {
      return json({ error: 'Payment verification failed' }, 400);
    }

    const supabase = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
    );

    const { data: order, error } = await supabase
      .from('orders')
      .update({
        payment_status: 'paid',
        payment_method: 'online',
        razorpay_payment_id: rzpPaymentId,
        status: 'confirmed',
      })
      .eq('id', orderId)
      .eq('razorpay_order_id', rzpOrderId)
      .select('id, order_number, total')
      .maybeSingle();

    if (error) return json({ error: error.message }, 500);
    if (!order) return json({ error: 'Order not found for this payment' }, 404);

    // Hand made-to-order items to the print partner (no-op unless automatic mode is on).
    try {
      for (const provider of ['printify', 'printful', 'prodigi']) {
      const response = await fetch(`${Deno.env.get('SUPABASE_URL')}/functions/v1/${provider}-fulfill`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')}`,
        },
        body: JSON.stringify({ action: 'auto_submit', order_id: orderId }),
      });
      if (!response.ok) console.error('Print partner auto submission failed', provider, response.status);
      }
    } catch (e) {
      console.error('printify auto submit failed', e);
    }

    return json({ success: true, order });
  } catch (e) {
    console.error(e);
    return json({ error: 'Unexpected error verifying the payment' }, 500);
  }
});
