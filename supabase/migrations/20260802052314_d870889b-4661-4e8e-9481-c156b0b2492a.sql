CREATE TABLE public.brands (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  slug text not null unique,
  logo_url text,
  description text,
  display_order int not null default 0,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);
GRANT SELECT ON public.brands TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.brands TO authenticated;
GRANT ALL ON public.brands TO service_role;
ALTER TABLE public.brands ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Brands are viewable by everyone" ON public.brands FOR SELECT USING (true);
CREATE POLICY "Admins manage brands" ON public.brands FOR ALL TO authenticated USING (public.has_role(auth.uid(),'admin')) WITH CHECK (public.has_role(auth.uid(),'admin'));

ALTER TABLE public.products ADD COLUMN brand_id uuid REFERENCES public.brands(id) ON DELETE SET NULL;
CREATE INDEX idx_products_brand_id ON public.products(brand_id);

INSERT INTO public.brands (name, slug, logo_url, display_order) VALUES
  ('Apple','apple','https://logo.clearbit.com/apple.com',1),
  ('Samsung','samsung','https://logo.clearbit.com/samsung.com',2),
  ('Nike','nike','https://logo.clearbit.com/nike.com',3),
  ('Adidas','adidas','https://logo.clearbit.com/adidas.com',4),
  ('Sony','sony','https://logo.clearbit.com/sony.com',5),
  ('Dyson','dyson','https://logo.clearbit.com/dyson.com',6),
  ('Philips','philips','https://logo.clearbit.com/philips.com',7),
  ('Lego','lego','https://logo.clearbit.com/lego.com',8),
  ('Bose','bose','https://logo.clearbit.com/bose.com',9),
  ('KitchenAid','kitchenaid','https://logo.clearbit.com/kitchenaid.com',10),
  ('Logitech','logitech','https://logo.clearbit.com/logitech.com',11),
  ('Instant Pot','instant-pot','https://logo.clearbit.com/instantbrands.com',12);