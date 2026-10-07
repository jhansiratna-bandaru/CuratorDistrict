-- Add missing popular brands seen in product titles
INSERT INTO public.brands (name, slug, logo_url, is_active, display_order)
SELECT v.name, v.slug, v.logo, true, 100
FROM (VALUES
  ('Michael Kors','michael-kors','https://www.google.com/s2/favicons?sz=128&domain=michaelkors.com'),
  ('Roborock','roborock','https://www.google.com/s2/favicons?sz=128&domain=roborock.com'),
  ('TP-Link','tp-link','https://www.google.com/s2/favicons?sz=128&domain=tp-link.com'),
  ('Jackery','jackery','https://www.google.com/s2/favicons?sz=128&domain=jackery.com'),
  ('Skullcandy','skullcandy','https://www.google.com/s2/favicons?sz=128&domain=skullcandy.com')
) AS v(name, slug, logo)
WHERE NOT EXISTS (SELECT 1 FROM public.brands b WHERE b.slug = v.slug);

-- Auto-tag existing untagged products whose title starts with / contains a brand name
UPDATE public.products p
SET brand_id = b.id
FROM public.brands b
WHERE p.brand_id IS NULL
  AND length(b.name) >= 3
  AND p.title ~* ('(^|[^a-z0-9])' || regexp_replace(b.name, '([.*+?^${}()|\[\]\\])', '\\\1', 'g') || '([^a-z0-9]|$)');