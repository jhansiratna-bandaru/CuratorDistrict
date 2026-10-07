CREATE TABLE public.deep_links (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code text NOT NULL UNIQUE,
  owner_id uuid REFERENCES auth.users(id) ON DELETE CASCADE,
  source_url text NOT NULL,
  target_url text NOT NULL,
  amazon_tag text,
  title text,
  clicks integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.deep_links TO authenticated;
GRANT ALL ON public.deep_links TO service_role;
ALTER TABLE public.deep_links ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Owners manage their deep links" ON public.deep_links FOR ALL TO authenticated
  USING (auth.uid() = owner_id OR public.has_role(auth.uid(), 'admin'))
  WITH CHECK (auth.uid() = owner_id OR public.has_role(auth.uid(), 'admin'));
CREATE INDEX idx_deep_links_owner ON public.deep_links(owner_id, created_at DESC);