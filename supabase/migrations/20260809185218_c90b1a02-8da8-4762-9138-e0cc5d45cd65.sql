-- 1. animatics: owner-scoped
DROP POLICY IF EXISTS "authenticated read animatics" ON public.animatics;
DROP POLICY IF EXISTS "authenticated update animatics" ON public.animatics;
DROP POLICY IF EXISTS "authenticated insert animatics" ON public.animatics;
DROP POLICY IF EXISTS "authenticated delete animatics" ON public.animatics;

CREATE POLICY "Users read own animatics" ON public.animatics
  FOR SELECT TO authenticated USING (auth.uid() = user_id);
CREATE POLICY "Users insert own animatics" ON public.animatics
  FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users update own animatics" ON public.animatics
  FOR UPDATE TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users delete own animatics" ON public.animatics
  FOR DELETE TO authenticated USING (auth.uid() = user_id);

-- 2. profiles: private base table + safe public view
DROP POLICY IF EXISTS "Public profiles are viewable" ON public.profiles;
CREATE POLICY "Users read own profile" ON public.profiles
  FOR SELECT TO authenticated USING (auth.uid() = id OR public.has_role(auth.uid(), 'admin'));

CREATE OR REPLACE VIEW public.public_profiles AS
  SELECT id, display_name, avatar_url FROM public.profiles;
GRANT SELECT ON public.public_profiles TO anon, authenticated;

-- 3. subadmin_profiles: drop unused credential columns
ALTER TABLE public.subadmin_profiles
  DROP COLUMN IF EXISTS amazon_access_key,
  DROP COLUMN IF EXISTS amazon_secret_key;

-- 4. user_roles: no public read
DROP POLICY IF EXISTS "Anyone can read roles" ON public.user_roles;
CREATE POLICY "Users read own roles" ON public.user_roles
  FOR SELECT TO authenticated USING (auth.uid() = user_id OR public.has_role(auth.uid(), 'admin'));
REVOKE SELECT ON public.user_roles FROM anon;