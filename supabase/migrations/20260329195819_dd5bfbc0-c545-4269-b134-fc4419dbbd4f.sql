CREATE POLICY "Public can read social settings" ON public.admin_settings
  FOR SELECT TO anon, authenticated
  USING (key IN ('whatsapp_group_url', 'x_social_url'));