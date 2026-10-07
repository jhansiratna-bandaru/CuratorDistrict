-- Media + product sharing in posts and chat
ALTER TABLE public.community_posts ADD COLUMN IF NOT EXISTS video_urls text[] NOT NULL DEFAULT '{}';
ALTER TABLE public.community_messages ADD COLUMN IF NOT EXISTS media_url text;
ALTER TABLE public.community_messages ADD COLUMN IF NOT EXISTS media_type text;
ALTER TABLE public.community_messages ADD COLUMN IF NOT EXISTS product_ids uuid[] NOT NULL DEFAULT '{}';
ALTER TABLE public.community_messages ALTER COLUMN body SET DEFAULT '';
ALTER TABLE public.community_post_comments ADD COLUMN IF NOT EXISTS media_url text;
ALTER TABLE public.community_post_comments ADD COLUMN IF NOT EXISTS media_type text;

-- Allow signed-in members to upload community media into the existing public product-images bucket
DROP POLICY IF EXISTS "Members can upload community media" ON storage.objects;
CREATE POLICY "Members can upload community media"
ON storage.objects FOR INSERT TO authenticated
WITH CHECK (bucket_id = 'product-images' AND (storage.foldername(name))[1] = 'community');

DROP POLICY IF EXISTS "Members can remove their community media" ON storage.objects;
CREATE POLICY "Members can remove their community media"
ON storage.objects FOR DELETE TO authenticated
USING (bucket_id = 'product-images' AND (storage.foldername(name))[1] = 'community' AND owner = auth.uid());

-- Networking: curator networking profiles
CREATE TABLE IF NOT EXISTS public.network_profiles (
  user_id uuid NOT NULL PRIMARY KEY,
  headline text,
  bio text,
  niches text[] NOT NULL DEFAULT '{}',
  looking_for text[] NOT NULL DEFAULT '{}',
  open_to_collab boolean NOT NULL DEFAULT true,
  location text,
  website text,
  socials jsonb NOT NULL DEFAULT '{}'::jsonb,
  is_visible boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.network_profiles TO authenticated;
GRANT SELECT ON public.network_profiles TO anon;
GRANT ALL ON public.network_profiles TO service_role;
ALTER TABLE public.network_profiles ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Visible network profiles are public" ON public.network_profiles FOR SELECT USING (is_visible = true OR user_id = auth.uid() OR public.has_role(auth.uid(),'admin'));
CREATE POLICY "Users manage their network profile" ON public.network_profiles FOR INSERT TO authenticated WITH CHECK (user_id = auth.uid());
CREATE POLICY "Users update their network profile" ON public.network_profiles FOR UPDATE TO authenticated USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());
CREATE POLICY "Users delete their network profile" ON public.network_profiles FOR DELETE TO authenticated USING (user_id = auth.uid() OR public.has_role(auth.uid(),'admin'));
CREATE TRIGGER network_profiles_updated_at BEFORE UPDATE ON public.network_profiles FOR EACH ROW EXECUTE FUNCTION public.update_updated_at();

-- Networking: connection requests between curators
CREATE TABLE IF NOT EXISTS public.network_connections (
  id uuid NOT NULL PRIMARY KEY DEFAULT gen_random_uuid(),
  requester_id uuid NOT NULL,
  addressee_id uuid NOT NULL,
  status text NOT NULL DEFAULT 'pending',
  message text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (requester_id, addressee_id)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.network_connections TO authenticated;
GRANT ALL ON public.network_connections TO service_role;
ALTER TABLE public.network_connections ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Participants read connections" ON public.network_connections FOR SELECT TO authenticated USING (requester_id = auth.uid() OR addressee_id = auth.uid() OR public.has_role(auth.uid(),'admin'));
CREATE POLICY "Users send connection requests" ON public.network_connections FOR INSERT TO authenticated WITH CHECK (requester_id = auth.uid());
CREATE POLICY "Participants update connections" ON public.network_connections FOR UPDATE TO authenticated USING (requester_id = auth.uid() OR addressee_id = auth.uid()) WITH CHECK (requester_id = auth.uid() OR addressee_id = auth.uid());
CREATE POLICY "Participants delete connections" ON public.network_connections FOR DELETE TO authenticated USING (requester_id = auth.uid() OR addressee_id = auth.uid());
CREATE TRIGGER network_connections_updated_at BEFORE UPDATE ON public.network_connections FOR EACH ROW EXECUTE FUNCTION public.update_updated_at();

CREATE INDEX IF NOT EXISTS network_connections_addressee_idx ON public.network_connections (addressee_id, status);
CREATE INDEX IF NOT EXISTS network_profiles_visible_idx ON public.network_profiles (is_visible);
