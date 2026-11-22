ALTER TABLE public.subadmin_profiles ADD COLUMN IF NOT EXISTS is_customizable boolean NOT NULL DEFAULT false;
ALTER TABLE public.products
  ADD COLUMN IF NOT EXISTS pod_provider text,
  ADD COLUMN IF NOT EXISTS pod_blank_id uuid,
  ADD COLUMN IF NOT EXISTS pod_design_url text,
  ADD COLUMN IF NOT EXISTS printful_variant_id bigint;
ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS printful_order_id text,
  ADD COLUMN IF NOT EXISTS printful_status text;

CREATE TABLE public.pod_blanks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  provider text NOT NULL CHECK (provider IN ('printify','printful')),
  title text NOT NULL,
  image_url text,
  external_product_id text NOT NULL,
  print_provider_id integer,
  variants jsonb NOT NULL DEFAULT '[]'::jsonb,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.pod_blanks TO authenticated;
GRANT INSERT, UPDATE, DELETE ON public.pod_blanks TO authenticated;
GRANT ALL ON public.pod_blanks TO service_role;
ALTER TABLE public.pod_blanks ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Signed-in read active blanks" ON public.pod_blanks FOR SELECT TO authenticated
  USING (is_active OR public.has_role(auth.uid(),'admin'));
CREATE POLICY "Admins manage blanks" ON public.pod_blanks FOR ALL TO authenticated
  USING (public.has_role(auth.uid(),'admin')) WITH CHECK (public.has_role(auth.uid(),'admin'));

CREATE TABLE public.pod_designs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid,
  title text NOT NULL,
  image_url text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, DELETE ON public.pod_designs TO authenticated;
GRANT ALL ON public.pod_designs TO service_role;
ALTER TABLE public.pod_designs ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Read shared or own designs" ON public.pod_designs FOR SELECT TO authenticated
  USING (owner_id IS NULL OR owner_id = auth.uid() OR public.has_role(auth.uid(),'admin'));
CREATE POLICY "Add own or shared (admin) designs" ON public.pod_designs FOR INSERT TO authenticated
  WITH CHECK (owner_id = auth.uid() OR (owner_id IS NULL AND public.has_role(auth.uid(),'admin')));
CREATE POLICY "Delete own or admin designs" ON public.pod_designs FOR DELETE TO authenticated
  USING (owner_id = auth.uid() OR public.has_role(auth.uid(),'admin'));