CREATE TABLE public.promo_codes (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 code text NOT NULL UNIQUE,
 discount_type text NOT NULL DEFAULT 'percent' CHECK (discount_type IN ('percent','fixed')),
 amount numeric NOT NULL DEFAULT 10 CHECK (amount > 0),
 min_spend numeric NOT NULL DEFAULT 0,
 max_uses integer,
 used_count integer NOT NULL DEFAULT 0,
 starts_at timestamptz NOT NULL DEFAULT now(),
 ends_at timestamptz,
 is_active boolean NOT NULL DEFAULT true,
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE public.flash_sales (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 product_id uuid NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
 sale_price numeric NOT NULL CHECK (sale_price >= 0),
 starts_at timestamptz NOT NULL DEFAULT now(),
 ends_at timestamptz NOT NULL,
 is_active boolean NOT NULL DEFAULT true,
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE public.curator_payouts (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 shop_owner_id uuid NOT NULL,
 amount numeric NOT NULL,
 currency text NOT NULL DEFAULT 'USD',
 period_label text,
 status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','paid')),
 reference text,
 notes text,
 paid_at timestamptz,
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE public.admin_audit_log (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 actor_id uuid,
 action text NOT NULL,
 target text,
 details jsonb NOT NULL DEFAULT '{}'::jsonb,
 created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.promo_codes, public.flash_sales, public.curator_payouts TO authenticated;
GRANT SELECT, INSERT ON public.admin_audit_log TO authenticated;
GRANT ALL ON public.promo_codes, public.flash_sales, public.curator_payouts, public.admin_audit_log TO service_role;
ALTER TABLE public.promo_codes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.flash_sales ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.curator_payouts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.admin_audit_log ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admins manage promo codes" ON public.promo_codes FOR ALL TO authenticated USING (public.has_role(auth.uid(),'admin')) WITH CHECK (public.has_role(auth.uid(),'admin'));
CREATE POLICY "Admins manage flash sales" ON public.flash_sales FOR ALL TO authenticated USING (public.has_role(auth.uid(),'admin')) WITH CHECK (public.has_role(auth.uid(),'admin'));
CREATE POLICY "Admins manage payouts" ON public.curator_payouts FOR ALL TO authenticated USING (public.has_role(auth.uid(),'admin')) WITH CHECK (public.has_role(auth.uid(),'admin'));
CREATE POLICY "Shops view own payouts" ON public.curator_payouts FOR SELECT TO authenticated USING (shop_owner_id = auth.uid());
CREATE POLICY "Admins read audit log" ON public.admin_audit_log FOR SELECT TO authenticated USING (public.has_role(auth.uid(),'admin'));
CREATE POLICY "Admins write audit log" ON public.admin_audit_log FOR INSERT TO authenticated WITH CHECK (public.has_role(auth.uid(),'admin') AND actor_id = auth.uid());