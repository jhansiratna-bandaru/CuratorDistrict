ALTER TABLE public.products ADD COLUMN IF NOT EXISTS expired_at timestamptz;
UPDATE public.products SET expired_at = now() WHERE is_hidden = true AND expired_at IS NULL;