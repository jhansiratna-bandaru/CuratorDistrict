
CREATE TABLE IF NOT EXISTS public.subadmin_profiles (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  display_name text NOT NULL,
  shop_slug text NOT NULL UNIQUE,
  amazon_tag text,
  amazon_access_key text,
  amazon_secret_key text,
  allowed_pages text[] NOT NULL DEFAULT ARRAY['products','social','analytics']::text[],
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.subadmin_profiles ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Subadmin profiles public read"
  ON public.subadmin_profiles FOR SELECT USING (true);

CREATE POLICY "Admins manage subadmin profiles"
  ON public.subadmin_profiles FOR ALL TO authenticated
  USING (has_role(auth.uid(), 'admin'::app_role))
  WITH CHECK (has_role(auth.uid(), 'admin'::app_role));

CREATE POLICY "Subadmin updates own profile"
  ON public.subadmin_profiles FOR UPDATE TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id AND has_role(auth.uid(), 'subadmin'::app_role));

CREATE TRIGGER trg_subadmin_profiles_updated_at
  BEFORE UPDATE ON public.subadmin_profiles
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at();

ALTER TABLE public.products ADD COLUMN IF NOT EXISTS owner_id uuid;
CREATE INDEX IF NOT EXISTS idx_products_owner_id ON public.products(owner_id);

CREATE POLICY "Subadmins insert own products"
  ON public.products FOR INSERT TO authenticated
  WITH CHECK (has_role(auth.uid(), 'subadmin'::app_role) AND owner_id = auth.uid());

CREATE POLICY "Subadmins update own products"
  ON public.products FOR UPDATE TO authenticated
  USING (has_role(auth.uid(), 'subadmin'::app_role) AND owner_id = auth.uid())
  WITH CHECK (has_role(auth.uid(), 'subadmin'::app_role) AND owner_id = auth.uid());

CREATE POLICY "Subadmins delete own products"
  ON public.products FOR DELETE TO authenticated
  USING (has_role(auth.uid(), 'subadmin'::app_role) AND owner_id = auth.uid());

CREATE POLICY "Subadmins manage own listings"
  ON public.platform_listings FOR ALL TO authenticated
  USING (
    has_role(auth.uid(), 'subadmin'::app_role)
    AND EXISTS (SELECT 1 FROM public.products p WHERE p.id = platform_listings.product_id AND p.owner_id = auth.uid())
  )
  WITH CHECK (
    has_role(auth.uid(), 'subadmin'::app_role)
    AND EXISTS (SELECT 1 FROM public.products p WHERE p.id = platform_listings.product_id AND p.owner_id = auth.uid())
  );

CREATE POLICY "Subadmins manage own ad videos"
  ON public.product_ad_videos FOR ALL TO authenticated
  USING (
    has_role(auth.uid(), 'subadmin'::app_role)
    AND EXISTS (SELECT 1 FROM public.products p WHERE p.id = product_ad_videos.product_id AND p.owner_id = auth.uid())
  )
  WITH CHECK (
    has_role(auth.uid(), 'subadmin'::app_role)
    AND EXISTS (SELECT 1 FROM public.products p WHERE p.id = product_ad_videos.product_id AND p.owner_id = auth.uid())
  );

CREATE POLICY "Subadmins view own clicks"
  ON public.affiliate_clicks FOR SELECT TO authenticated
  USING (
    has_role(auth.uid(), 'subadmin'::app_role)
    AND EXISTS (SELECT 1 FROM public.products p WHERE p.id = affiliate_clicks.product_id AND p.owner_id = auth.uid())
  );
