GRANT INSERT ON public.curator_applications TO anon, authenticated;
GRANT SELECT, UPDATE, DELETE ON public.curator_applications TO authenticated;
GRANT ALL ON public.curator_applications TO service_role;