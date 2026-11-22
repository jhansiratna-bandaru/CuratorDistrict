CREATE TABLE public.home_discovery_tiles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  kind text NOT NULL CHECK (kind IN ('season', 'mood')),
  title text NOT NULL,
  description text,
  tagline text,
  ai_hint text,
  image_url text,
  display_order integer NOT NULL DEFAULT 0,
  is_active boolean NOT NULL DEFAULT true,
  starts_on date,
  ends_on date,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT ON public.home_discovery_tiles TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.home_discovery_tiles TO authenticated;
GRANT ALL ON public.home_discovery_tiles TO service_role;

ALTER TABLE public.home_discovery_tiles ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Anyone can view active discovery tiles"
ON public.home_discovery_tiles FOR SELECT
TO anon, authenticated
USING (is_active OR public.has_role(auth.uid(), 'admin'::app_role));

CREATE POLICY "Admins create discovery tiles"
ON public.home_discovery_tiles FOR INSERT
TO authenticated
WITH CHECK (public.has_role(auth.uid(), 'admin'::app_role));

CREATE POLICY "Admins update discovery tiles"
ON public.home_discovery_tiles FOR UPDATE
TO authenticated
USING (public.has_role(auth.uid(), 'admin'::app_role))
WITH CHECK (public.has_role(auth.uid(), 'admin'::app_role));

CREATE POLICY "Admins delete discovery tiles"
ON public.home_discovery_tiles FOR DELETE
TO authenticated
USING (public.has_role(auth.uid(), 'admin'::app_role));

CREATE INDEX home_discovery_tiles_kind_order_idx ON public.home_discovery_tiles (kind, display_order);

CREATE TRIGGER home_discovery_tiles_updated_at
BEFORE UPDATE ON public.home_discovery_tiles
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at();