ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS stripe_checkout_session_id text;
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS stripe_payment_intent_id text;
CREATE UNIQUE INDEX IF NOT EXISTS orders_stripe_session_unique ON public.orders(stripe_checkout_session_id) WHERE stripe_checkout_session_id IS NOT NULL;
REVOKE INSERT ON public.orders, public.order_items FROM anon, authenticated;
GRANT ALL ON public.orders, public.order_items TO service_role;
ALTER TABLE public.store_settings ALTER COLUMN cod_enabled SET DEFAULT false;
ALTER TABLE public.store_settings ALTER COLUMN online_enabled SET DEFAULT true;
CREATE OR REPLACE FUNCTION public.enforce_stripe_order_rules() RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
 IF TG_OP = 'INSERT' AND NEW.payment_method <> 'online' THEN RAISE EXCEPTION 'Own-shop orders require Stripe online payment; cash on delivery is unavailable'; END IF;
 IF TG_OP = 'UPDATE' AND current_user IN ('anon','authenticated') AND (NEW.payment_status IS DISTINCT FROM OLD.payment_status OR NEW.payment_method IS DISTINCT FROM OLD.payment_method OR NEW.total IS DISTINCT FROM OLD.total OR NEW.subtotal IS DISTINCT FROM OLD.subtotal OR NEW.shipping_fee IS DISTINCT FROM OLD.shipping_fee OR NEW.tax IS DISTINCT FROM OLD.tax OR NEW.currency IS DISTINCT FROM OLD.currency OR NEW.stripe_checkout_session_id IS DISTINCT FROM OLD.stripe_checkout_session_id OR NEW.stripe_payment_intent_id IS DISTINCT FROM OLD.stripe_payment_intent_id OR NEW.owner_id IS DISTINCT FROM OLD.owner_id OR NEW.user_id IS DISTINCT FROM OLD.user_id) THEN RAISE EXCEPTION 'Payment fields can only be updated by verified server-side payments'; END IF;
 IF NEW.stripe_checkout_session_id IS NOT NULL AND NEW.payment_status <> 'paid' AND NEW.status IN ('confirmed','packed','shipped','delivered') THEN RAISE EXCEPTION 'Payment must be verified before fulfillment'; END IF;
 RETURN NEW;
END; $$;
CREATE TRIGGER enforce_stripe_order_rules BEFORE INSERT OR UPDATE ON public.orders FOR EACH ROW EXECUTE FUNCTION public.enforce_stripe_order_rules();
CREATE OR REPLACE FUNCTION public.enforce_online_store_settings() RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$ BEGIN NEW.cod_enabled := false; NEW.online_enabled := true; RETURN NEW; END; $$;
CREATE TRIGGER enforce_online_store_settings BEFORE INSERT OR UPDATE ON public.store_settings FOR EACH ROW EXECUTE FUNCTION public.enforce_online_store_settings();
COMMENT ON COLUMN public.orders.razorpay_order_id IS 'DEPRECATED: new own-shop orders use stripe_checkout_session_id; retained for historical orders';
COMMENT ON COLUMN public.orders.razorpay_payment_id IS 'DEPRECATED: new own-shop orders use stripe_payment_intent_id; retained for historical orders';