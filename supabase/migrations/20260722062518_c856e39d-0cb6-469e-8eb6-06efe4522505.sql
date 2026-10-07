
UPDATE public.banners SET is_active = false WHERE placement = 'hero_image';
INSERT INTO public.banners (title, image_url, media_type, placement, is_active, display_order, link_url)
VALUES
  ('Timeless Green', '/__l5e/assets-v1/0f44f9e6-434e-4df6-8f4d-433998d0be42/banner-watch.jpg', 'image', 'hero_image', true, 1, NULL),
  ('Gold Standard', '/__l5e/assets-v1/a38e4744-48c1-477d-a4a6-3b49c1d9db82/banner-ring.jpg', 'image', 'hero_image', true, 2, NULL),
  ('Paradoxe', '/__l5e/assets-v1/30ecb69f-024d-42f5-ad49-cb9a67abfd09/banner-perfume.jpg', 'image', 'hero_image', true, 3, NULL);
