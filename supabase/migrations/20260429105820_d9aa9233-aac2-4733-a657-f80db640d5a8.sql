-- Expand the existing public-read policy on admin_settings to include the new social URL keys
DROP POLICY IF EXISTS "Public can read social settings" ON public.admin_settings;

CREATE POLICY "Public can read social settings"
ON public.admin_settings
FOR SELECT
TO anon, authenticated
USING (key = ANY (ARRAY[
  'whatsapp_group_url'::text,
  'x_social_url'::text,
  'instagram_url'::text,
  'facebook_url'::text,
  'pinterest_url'::text
]));