
-- Drop restrictive SELECT policies and recreate as permissive

-- products
DROP POLICY IF EXISTS "Products are public" ON public.products;
CREATE POLICY "Products are public" ON public.products FOR SELECT USING (true);

-- categories
DROP POLICY IF EXISTS "Categories are public" ON public.categories;
CREATE POLICY "Categories are public" ON public.categories FOR SELECT USING (true);

-- platforms
DROP POLICY IF EXISTS "Platforms are public" ON public.platforms;
CREATE POLICY "Platforms are public" ON public.platforms FOR SELECT USING (true);

-- platform_listings
DROP POLICY IF EXISTS "Listings are public" ON public.platform_listings;
CREATE POLICY "Listings are public" ON public.platform_listings FOR SELECT USING (true);

-- price_history
DROP POLICY IF EXISTS "Price history is public" ON public.price_history;
CREATE POLICY "Price history is public" ON public.price_history FOR SELECT USING (true);

-- user_roles
DROP POLICY IF EXISTS "Anyone can read roles" ON public.user_roles;
CREATE POLICY "Anyone can read roles" ON public.user_roles FOR SELECT USING (true);

-- profiles
DROP POLICY IF EXISTS "Public profiles are viewable" ON public.profiles;
CREATE POLICY "Public profiles are viewable" ON public.profiles FOR SELECT USING (true);

-- affiliate_clicks (admin view)
DROP POLICY IF EXISTS "Admins view clicks" ON public.affiliate_clicks;
CREATE POLICY "Admins view clicks" ON public.affiliate_clicks FOR SELECT USING (has_role(auth.uid(), 'admin'::app_role));

-- Also fix INSERT policies that need to be permissive
DROP POLICY IF EXISTS "Track clicks" ON public.affiliate_clicks;
CREATE POLICY "Track clicks" ON public.affiliate_clicks FOR INSERT WITH CHECK (true);

-- Fix admin management policies to be permissive
DROP POLICY IF EXISTS "Admins manage products" ON public.products;
CREATE POLICY "Admins manage products" ON public.products FOR INSERT WITH CHECK (has_role(auth.uid(), 'admin'::app_role));
DROP POLICY IF EXISTS "Admins update products" ON public.products;
CREATE POLICY "Admins update products" ON public.products FOR UPDATE USING (has_role(auth.uid(), 'admin'::app_role));
DROP POLICY IF EXISTS "Admins delete products" ON public.products;
CREATE POLICY "Admins delete products" ON public.products FOR DELETE USING (has_role(auth.uid(), 'admin'::app_role));

DROP POLICY IF EXISTS "Admins manage categories" ON public.categories;
CREATE POLICY "Admins manage categories" ON public.categories FOR INSERT WITH CHECK (has_role(auth.uid(), 'admin'::app_role));
DROP POLICY IF EXISTS "Admins update categories" ON public.categories;
CREATE POLICY "Admins update categories" ON public.categories FOR UPDATE USING (has_role(auth.uid(), 'admin'::app_role));
DROP POLICY IF EXISTS "Admins delete categories" ON public.categories;
CREATE POLICY "Admins delete categories" ON public.categories FOR DELETE USING (has_role(auth.uid(), 'admin'::app_role));

DROP POLICY IF EXISTS "Admins manage platforms" ON public.platforms;
CREATE POLICY "Admins manage platforms" ON public.platforms FOR INSERT WITH CHECK (has_role(auth.uid(), 'admin'::app_role));
DROP POLICY IF EXISTS "Admins update platforms" ON public.platforms;
CREATE POLICY "Admins update platforms" ON public.platforms FOR UPDATE USING (has_role(auth.uid(), 'admin'::app_role));
DROP POLICY IF EXISTS "Admins delete platforms" ON public.platforms;
CREATE POLICY "Admins delete platforms" ON public.platforms FOR DELETE USING (has_role(auth.uid(), 'admin'::app_role));

DROP POLICY IF EXISTS "Admins manage listings" ON public.platform_listings;
CREATE POLICY "Admins manage listings" ON public.platform_listings FOR INSERT WITH CHECK (has_role(auth.uid(), 'admin'::app_role));
DROP POLICY IF EXISTS "Admins update listings" ON public.platform_listings;
CREATE POLICY "Admins update listings" ON public.platform_listings FOR UPDATE USING (has_role(auth.uid(), 'admin'::app_role));
DROP POLICY IF EXISTS "Admins delete listings" ON public.platform_listings;
CREATE POLICY "Admins delete listings" ON public.platform_listings FOR DELETE USING (has_role(auth.uid(), 'admin'::app_role));

DROP POLICY IF EXISTS "Admins manage price history" ON public.price_history;
CREATE POLICY "Admins manage price history" ON public.price_history FOR INSERT WITH CHECK (has_role(auth.uid(), 'admin'::app_role));

DROP POLICY IF EXISTS "Admins manage roles" ON public.user_roles;
CREATE POLICY "Admins manage roles" ON public.user_roles FOR ALL USING (has_role(auth.uid(), 'admin'::app_role));

DROP POLICY IF EXISTS "Users can update own profile" ON public.profiles;
CREATE POLICY "Users can update own profile" ON public.profiles FOR UPDATE USING (auth.uid() = id);
