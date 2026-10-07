ALTER TABLE public.banners
  ADD COLUMN IF NOT EXISTS media_type text NOT NULL DEFAULT 'image',
  ADD COLUMN IF NOT EXISTS media_url text;

ALTER TABLE public.banners
  ALTER COLUMN image_url DROP NOT NULL;