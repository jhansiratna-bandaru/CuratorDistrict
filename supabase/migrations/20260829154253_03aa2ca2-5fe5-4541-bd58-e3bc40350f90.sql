ALTER TABLE public.product_ad_videos
  ADD COLUMN IF NOT EXISTS engine text,
  ADD COLUMN IF NOT EXISTS resolution text,
  ADD COLUMN IF NOT EXISTS scene_plan jsonb,
  ADD COLUMN IF NOT EXISTS approved boolean NOT NULL DEFAULT false;