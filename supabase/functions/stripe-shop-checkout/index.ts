import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors';
import { z } from 'npm:zod@3.25.76';
import { stripeClients } from '../_shared/stripe-orders.ts';
import { checkoutLine, SHOP_PAYMENT_METHOD, SHOP_CURRENCY, SHOP_COUNTRY, flashOptionPrice, promoDiscount, allocateDiscount } from '../_shared/shop-checkout-rules.ts';
import { enforceMaintenance } from '../_shared/maintenance.ts';
import { quoteDelivery } from '../_shared/shipping-quotes.ts';

const Address = z.object({
  customer_name: z.string().trim().min(1).max(200), customer_email: z.string().email().max(254), customer_phone: z.string().trim().min(5).max(40),
  address_line1: z.string().trim().min(1).max(250), address_line2: z.string().trim().max(250).default(''), city: z.string().trim().min(1).max(100),
  state: z.string().trim().min(1).max(100), postal_code: z.string().trim().regex(/^\d{5}(-\d{4})?$/), country: z.literal(SHOP_COUNTRY), notes: z.string().max(2000).default(''),
});
const Body = z.object({ action: z.enum(['quote','checkout']).default('checkout'), payment_method: z.literal('online').optional(), promo_code: z.string().trim().max(30).regex(/^[A-Za-z0-9_-]*$/).optional(), owner_id: z.string().uuid(), request_id: z.string().uuid(), address: Address, items: z.array(z.object({
  product_id: z.string().uuid(), quantity: z.number().int().min(1).max(100),
  customization: z.object({ artwork_url: z.string().url().max(2000).refine(s => s.startsWith('https://')).optional(), custom_text: z.string().max(500).optional() }).default({}),
})).min(1).max(50) });

Deno.serve(async req => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405);
  const restricted = await enforceMaintenance(req); if (restricted) return restricted;
  try {
    const parsed = Body.safeParse(await req.json().catch(() => null));
    if (!parsed.success) return json({ error: 'Enter a valid US address, email and product quantities.' }, 400);
    const { owner_id, items, address, request_id } = parsed.data;
    if (new Set(items.map(i => i.product_id)).size !== items.length) return json({ error: 'Duplicate cart products' }, 400);
    const origin = req.headers.get('origin') ?? '';
    const allowed = ['https://www.curatordistrict.com','https://curatordistrict.com','https://clever-deal-hunt.lovable.app','http://localhost:8080'];
    if (!allowed.includes(origin) && !/^https:\/\/[a-z0-9-]+\.lovable\.app$/.test(origin)) return json({ error: 'Invalid checkout origin' }, 400);
    const { stripe, admin } = stripeClients();
    const token = req.headers.get('authorization')?.replace(/^Bearer\s+/i, '');
    let userId: string | null = null;
    // Anonymous API keys are not sessions; signed-in sessions are always checked server-side.
    if (token && token !== Deno.env.get('SUPABASE_ANON_KEY')) {
      const { data, error } = await admin.auth.getUser(token);
      if (!error) userId = data.user?.id ?? null;
    }
    const [{ data: shop }, { data: settings }, { data: zones }, { data: products, error: pe }] = await Promise.all([
      admin.from('subadmin_profiles').select('is_active,store_type').eq('user_id', owner_id).maybeSingle(),
      admin.from('store_settings').select('*').eq('owner_id', owner_id).maybeSingle(),
      admin.from('shipping_zones').select('*').eq('owner_id', owner_id).eq('is_active', true).order('display_order'),
      admin.from('products').select('*,platform_listings(price,in_stock)').in('id', items.map(i => i.product_id)),
    ]);
    const { data: adminShop } = await admin.rpc('has_role', { _user_id: owner_id, _role: 'admin' });
    if ((!shop?.is_active || shop.store_type !== 'own') && !adminShop) return json({ error: 'This shop is unavailable.' }, 400);
    if (pe || !products || products.length !== items.length) return json({ error: 'Some products are no longer available.' }, 400);
    // Flash sales may target a product or its option group; group sales take the same amount off every option.
    const groupIds = [...new Set(products.map(p => p.pod_group_id).filter(Boolean))] as string[];
    const [{ data: flashSales }, { data: groupRows }] = await Promise.all([
      admin.from('flash_sales').select('*').in('product_id', [...items.map(i => i.product_id), ...groupIds]).eq('is_active', true),
      groupIds.length ? admin.from('products').select('pod_group_id,is_hidden,expired_at,platform_listings(price,in_stock)').in('pod_group_id', groupIds) : Promise.resolve({ data: [] as any[] }),
    ]);
    const groupFrom: Record<string, number> = {};
    for (const row of groupRows ?? []) {
      if (row.is_hidden || row.expired_at) continue;
      for (const l of row.platform_listings ?? []) if (l.in_stock && Number(l.price) > 0) groupFrom[row.pod_group_id] = Math.min(groupFrom[row.pod_group_id] ?? Infinity, Number(l.price));
    }
    const lines = items.map(item => {
      const p = products.find(p => p.id === item.product_id);
      if (!p || p.owner_id !== owner_id || p.store_type !== 'own' || p.is_hidden || p.expired_at) throw new Error('A product is unavailable or belongs to a different shop.');
      const prices = (p.platform_listings ?? []).filter((l: any) => l.in_stock && Number(l.price) > 0).map((l: any) => Number(l.price));
      if (!prices.length) throw new Error('A product is out of stock.');
      if (parsed.data.action !== 'quote' && p.allow_custom_design && !item.customization.artwork_url && !p.pod_design_url) throw new Error('Upload the required design before checkout.');
      const regular = Math.min(...prices);
      // Live flash sales are applied here, server-side, so the browser can never set its own price.
      const flash = Math.min(regular, ...(flashSales ?? [])
        .filter(s => s.product_id === p.id || (p.pod_group_id && s.product_id === p.pod_group_id))
        .map(s => (s.product_id === p.id ? flashOptionPrice(regular, regular, s) : flashOptionPrice(regular, groupFrom[p.pod_group_id] ?? regular, s)) ?? regular));
      return { p, item, ...checkoutLine(flash, item.quantity) };
    });
    const bookIds = lines.filter(l => l.p.pod_provider === 'lulu').map(l => l.p.id);
    const { data: bookSpecs, error: bookError } = bookIds.length ? await admin.from('book_print_specs').select('*').in('product_id', bookIds) : { data: [], error: null };
    if (bookError || bookIds.some(id => !bookSpecs?.some(s => s.product_id === id))) return json({ error: 'A book is missing its print files. Contact the shop before ordering.' }, 400);
    const subtotal = lines.reduce((s, l) => s + l.lineTotal, 0);
    const delivery = await quoteDelivery(admin, owner_id, lines, address, zones ?? [], settings);
    const promoCode = parsed.data.promo_code?.toUpperCase() || null;
    let discount = 0; let promoError: string | null = null;
    if (promoCode) {
      const { data: promo } = await admin.from('promo_codes').select('*').eq('code', promoCode).maybeSingle();
      const result = promoDiscount(promo, subtotal);
      if ('error' in result) promoError = result.error; else discount = result.discount;
    }
    if (promoError && parsed.data.action !== 'quote') return json({ error: promoError }, 400);
    const lineDiscounts = allocateDiscount(lines.map(l => Math.round(l.lineTotal * 100)), Math.round(discount * 100));
    const promoInfo = { discount, promo_code: discount > 0 ? promoCode : null, promo_error: promoError };
    if (parsed.data.action === 'quote') {
      try {
      const calculation = await stripe.tax.calculations.create({
        currency: SHOP_CURRENCY,
        customer_details: { address: { line1: address.address_line1, line2: address.address_line2, city: address.city, state: address.state, postal_code: address.postal_code, country: SHOP_COUNTRY }, address_source: 'shipping' },
        line_items: lines.map((l, i) => ({ amount: Math.round(l.lineTotal * 100) - lineDiscounts[i], quantity: l.item.quantity, reference: l.p.id, tax_behavior: 'exclusive', tax_code: 'txcd_99999999' })),
        shipping_cost: { amount: Math.round(delivery.fee * 100), tax_behavior: 'exclusive' },
      });
      return json({ ...promoInfo, subtotal, shipping_fee: delivery.fee, handling: delivery.handling, tax: calculation.tax_amount_exclusive / 100, total: calculation.amount_total / 100, tax_note: calculation.tax_amount_exclusive === 0 ? 'No sales tax collected for this destination under the store’s current tax registrations.' : 'Estimated sales tax; confirmed at payment.' });
      } catch (e) {
        const error = e as { code?: string };
        if (error.code !== 'stripe_tax_inactive') throw e;
        return json({ ...promoInfo, subtotal, shipping_fee: delivery.fee, handling: delivery.handling, tax: null, total: Math.round((subtotal - discount + delivery.fee) * 100) / 100, tax_note: 'Sales tax estimation is unavailable: Stripe Tax is not activated for the checkout account. Final tax must be confirmed by Stripe before payment.' });
      }
    }
    const lineItems = [];
    for (const line of lines) {
      const lookup = `cd_physical_${line.p.id}_${Math.round(line.unitPrice * 100)}_usd`;
      const { data: existing } = await stripe.prices.list({ lookup_keys: [lookup], limit: 1 });
      let price = existing[0];
      if (!price) {
        const product = await stripe.products.create({ name: line.p.title, tax_code: 'txcd_99999999', metadata: { cd_product_id: line.p.id }, ...(line.p.image_url?.startsWith('https://') ? { images: [line.p.image_url] } : {}) }, { idempotencyKey: `product-${lookup}` });
        price = await stripe.prices.create({ product: product.id, unit_amount: Math.round(line.unitPrice * 100), currency: SHOP_CURRENCY, tax_behavior: 'exclusive', lookup_key: lookup }, { idempotencyKey: `price-${lookup}` });
      }
      lineItems.push({ price: price.id, quantity: line.item.quantity });
    }
    const orderId = request_id;
    const { data: previous } = await admin.from('orders').select('stripe_checkout_session_id').eq('id', orderId).maybeSingle();
    if (previous?.stripe_checkout_session_id) {
      const old = await stripe.checkout.sessions.retrieve(previous.stripe_checkout_session_id);
      if (old.status === 'open' && old.url) return json({ url: old.url });
      return json({ error: 'This checkout has already ended. Please start again.' }, 409);
    }
    const { error: oe } = await admin.from('orders').insert({ id: orderId, owner_id, user_id: userId, ...address,
      payment_method: SHOP_PAYMENT_METHOD, payment_status: 'pending', status: 'pending', currency: 'USD', subtotal, shipping_fee: delivery.fee, tax: 0, discount, promo_code: promoInfo.promo_code, total: Math.round((subtotal - discount + delivery.fee) * 100) / 100, shipping_zone_id: delivery.zoneId,
    });
    if (oe) throw new Error('Could not save your order. Please try again.');
    const { error: ie } = await admin.from('order_items').insert(lines.map(l => ({ order_id: orderId, product_id: l.p.id, title: l.p.title, image_url: l.p.image_url,
      unit_price: l.unitPrice, quantity: l.item.quantity, line_total: l.lineTotal,
      customization: { ...l.item.customization, ...(l.p.pod_provider || l.p.printify_enabled ? { pod: l.p.pod_provider || 'printify' } : {}), ...(l.p.pod_provider === 'lulu' ? { lulu_book: bookSpecs?.find(s => s.product_id === l.p.id) } : {}) },
    })));
    if (ie) { await admin.from('orders').update({ status: 'cancelled' }).eq('id', orderId); throw new Error('Could not save order items.'); }
    try {
      const customer = await stripe.customers.create({ email: address.customer_email, name: address.customer_name,
        address: { line1: address.address_line1, line2: address.address_line2, city: address.city, state: address.state, postal_code: address.postal_code, country: 'US' },
        shipping: { name: address.customer_name, phone: address.customer_phone, address: { line1: address.address_line1, line2: address.address_line2, city: address.city, state: address.state, postal_code: address.postal_code, country: 'US' } },
      }, { idempotencyKey: `customer-${orderId}` });
      const coupon = discount > 0 ? await stripe.coupons.create({ amount_off: Math.round(discount * 100), currency: SHOP_CURRENCY, duration: 'once', max_redemptions: 1, name: `Promo ${promoCode}` }, { idempotencyKey: `coupon-${orderId}` }) : null;
      const session = await stripe.checkout.sessions.create({
        mode: 'payment', customer: customer.id, line_items: lineItems, automatic_tax: { enabled: true },
        ...(coupon ? { discounts: [{ coupon: coupon.id }] } : {}),
        billing_address_collection: 'required', customer_update: { address: 'auto' },
        shipping_options: [{ shipping_rate_data: { display_name: 'Delivery and handling', type: 'fixed_amount', fixed_amount: { amount: Math.round(delivery.fee * 100), currency: SHOP_CURRENCY }, tax_behavior: 'exclusive' } }],
        metadata: { order_id: orderId }, client_reference_id: orderId,
        success_url: `${origin}/cart?stripe_session={CHECKOUT_SESSION_ID}`, cancel_url: `${origin}/cart?payment=cancelled`,
      }, { idempotencyKey: `checkout-${orderId}` });
      const { error: se } = await admin.from('orders').update({ stripe_checkout_session_id: session.id }).eq('id', orderId);
      if (se || !session.url) { await stripe.checkout.sessions.expire(session.id); throw new Error('Could not save payment session.'); }
      return json({ url: session.url });
    } catch (e) { await admin.from('orders').update({ status: 'cancelled' }).eq('id', orderId); throw e; }
  } catch (e) {
    const stripeError = e as { type?: string; code?: string; param?: string; statusCode?: number };
    console.error('Stripe checkout failed', e instanceof Error ? e.name : 'UnknownError', stripeError.type ?? '', stripeError.code ?? '', stripeError.param ?? '', stripeError.statusCode ?? '');
    const message = e instanceof Error && !('type' in e) ? e.message : 'Stripe checkout is unavailable. The administrator should check Stripe Tax and account settings.';
    return json({ error: message }, 400);
  }
});