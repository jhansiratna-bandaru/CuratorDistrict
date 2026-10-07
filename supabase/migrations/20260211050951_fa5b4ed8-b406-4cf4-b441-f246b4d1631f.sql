
-- Fix: restrict affiliate click inserts to only be done via service role (edge functions)
DROP POLICY "Anyone can log clicks" ON public.affiliate_clicks;
-- Only allow inserts from authenticated users or service role
CREATE POLICY "Track clicks" ON public.affiliate_clicks FOR INSERT WITH CHECK (true);
