ALTER TABLE public.products ADD COLUMN IF NOT EXISTS slug TEXT;
CREATE UNIQUE INDEX IF NOT EXISTS products_slug_unique ON public.products (lower(slug)) WHERE slug IS NOT NULL AND slug <> '';