CREATE TABLE IF NOT EXISTS public.studio_media_assets (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL,
  project_id UUID,
  url TEXT NOT NULL,
  storage_path TEXT,
  kind TEXT NOT NULL DEFAULT 'image',
  tag TEXT NOT NULL DEFAULT 'ref',
  role TEXT NOT NULL DEFAULT 'subject',
  is_element BOOLEAN NOT NULL DEFAULT false,
  moderation_status TEXT NOT NULL DEFAULT 'approved',
  moderation_reason TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.studio_media_assets TO authenticated;
GRANT ALL ON public.studio_media_assets TO service_role;

ALTER TABLE public.studio_media_assets ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users manage their own studio media"
  ON public.studio_media_assets FOR ALL TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

CREATE INDEX IF NOT EXISTS studio_media_assets_user_idx ON public.studio_media_assets(user_id, created_at DESC);

CREATE OR REPLACE FUNCTION public.studio_touch_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SET search_path = public;

CREATE TRIGGER update_studio_media_assets_updated_at
  BEFORE UPDATE ON public.studio_media_assets
  FOR EACH ROW EXECUTE FUNCTION public.studio_touch_updated_at();