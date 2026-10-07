ALTER TABLE public.affiliate_clicks ADD COLUMN IF NOT EXISTS region text DEFAULT NULL;
ALTER TABLE public.affiliate_clicks ADD COLUMN IF NOT EXISTS country_code text DEFAULT NULL;
ALTER TABLE public.affiliate_clicks ADD COLUMN IF NOT EXISTS category_name text DEFAULT NULL;