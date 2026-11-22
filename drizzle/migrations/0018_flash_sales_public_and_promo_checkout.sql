GRANT SELECT ON public.flash_sales TO anon, authenticated;
GRANT ALL ON public.flash_sales TO service_role;
DROP POLICY IF EXISTS "Shoppers view live flash sales" ON public.flash_sales;
CREATE POLICY "Shoppers view live flash sales" ON public.flash_sales
  FOR SELECT TO anon, authenticated
  USING (is_active AND ends_at > now());

ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS discount numeric NOT NULL DEFAULT 0;
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS promo_code text;

CREATE OR REPLACE FUNCTION public.redeem_promo_code(_code text)
RETURNS void
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  UPDATE public.promo_codes SET used_count = used_count + 1 WHERE code = upper(_code);
$$;
REVOKE ALL ON FUNCTION public.redeem_promo_code(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.redeem_promo_code(text) TO service_role;