
CREATE TABLE IF NOT EXISTS public.product_pushes (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  product_id uuid NOT NULL,
  platform text NOT NULL,
  pushed_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (product_id, platform)
);

CREATE INDEX IF NOT EXISTS product_pushes_product_idx ON public.product_pushes(product_id);
CREATE INDEX IF NOT EXISTS product_pushes_platform_idx ON public.product_pushes(platform);

ALTER TABLE public.product_pushes ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admins read pushes" ON public.product_pushes
  FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Admins insert pushes" ON public.product_pushes
  FOR INSERT TO authenticated
  WITH CHECK (public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Admins delete pushes" ON public.product_pushes
  FOR DELETE TO authenticated
  USING (public.has_role(auth.uid(), 'admin'));
