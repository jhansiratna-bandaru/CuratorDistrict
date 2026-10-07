CREATE TABLE public.home_merchandising_rules (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id uuid NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  tab text NOT NULL CHECK (tab IN ('latest','looks','popular','wellness','for_you','inspired')),
  action text NOT NULL CHECK (action IN ('pin','feature','exclude','boost','suppress')),
  priority integer NOT NULL DEFAULT 0,
  reason text,
  is_active boolean NOT NULL DEFAULT true,
  active_from timestamptz NOT NULL DEFAULT now(),
  active_until timestamptz,
  creator_id uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (product_id, tab, action, creator_id)
);
GRANT SELECT ON public.home_merchandising_rules TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.home_merchandising_rules TO authenticated;
GRANT ALL ON public.home_merchandising_rules TO service_role;
ALTER TABLE public.home_merchandising_rules ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Anyone can read active merchandising rules" ON public.home_merchandising_rules
  FOR SELECT USING (is_active = true OR public.has_role(auth.uid(), 'admin') OR creator_id = auth.uid());
CREATE POLICY "Admins manage merchandising rules" ON public.home_merchandising_rules
  FOR ALL TO authenticated USING (public.has_role(auth.uid(), 'admin')) WITH CHECK (public.has_role(auth.uid(), 'admin'));
CREATE POLICY "Curators manage rules for own products" ON public.home_merchandising_rules
  FOR ALL TO authenticated
  USING (creator_id = auth.uid() AND EXISTS (SELECT 1 FROM public.products p WHERE p.id = product_id AND p.owner_id = auth.uid()))
  WITH CHECK (creator_id = auth.uid() AND EXISTS (SELECT 1 FROM public.products p WHERE p.id = product_id AND p.owner_id = auth.uid()));

CREATE TRIGGER trg_home_merch_rules_updated BEFORE UPDATE ON public.home_merchandising_rules
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at();

CREATE OR REPLACE FUNCTION public.get_active_home_merchandising_rules(_tab text)
RETURNS TABLE(product_id uuid, action text, priority integer)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT r.product_id, r.action, r.priority
  FROM public.home_merchandising_rules r
  WHERE r.tab = _tab AND r.is_active = true
    AND r.active_from <= now() AND (r.active_until IS NULL OR r.active_until > now())
  ORDER BY r.priority DESC, r.created_at DESC
$$;

CREATE OR REPLACE FUNCTION public.resolve_home_spotlight()
RETURNS uuid
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT r.product_id
  FROM public.home_merchandising_rules r
  JOIN public.products p ON p.id = r.product_id
  WHERE r.tab = 'latest' AND r.action = 'feature' AND r.is_active = true
    AND r.active_from <= now() AND (r.active_until IS NULL OR r.active_until > now())
    AND p.is_hidden = false AND (p.expired_at IS NULL OR p.expired_at > now())
  ORDER BY r.priority DESC, r.created_at DESC
  LIMIT 1
$$;

GRANT EXECUTE ON FUNCTION public.get_active_home_merchandising_rules(text) TO anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.resolve_home_spotlight() TO anon, authenticated, service_role;

-- Curators can upload music and story videos for their own posts
CREATE POLICY "Store owners insert music" ON public.music_tracks
  FOR INSERT TO authenticated WITH CHECK (public.has_role(auth.uid(), 'subadmin'));
CREATE POLICY "Store owners upload music files" ON storage.objects
  FOR INSERT TO authenticated WITH CHECK (bucket_id = 'music-library' AND public.has_role(auth.uid(), 'subadmin'));
CREATE POLICY "Store owners upload ad videos" ON storage.objects
  FOR INSERT TO authenticated WITH CHECK (bucket_id = 'ad-videos' AND public.has_role(auth.uid(), 'subadmin'));