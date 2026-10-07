ALTER TABLE public.product_ad_videos
  ADD COLUMN IF NOT EXISTS request_id text,
  ADD COLUMN IF NOT EXISTS status_url text,
  ADD COLUMN IF NOT EXISTS response_url text;