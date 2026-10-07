ALTER TABLE public.curator_applications
  ADD COLUMN IF NOT EXISTS seller_type text,
  ADD COLUMN IF NOT EXISTS referral_code text,
  ADD COLUMN IF NOT EXISTS stage text NOT NULL DEFAULT 'new',
  ADD COLUMN IF NOT EXISTS next_follow_up_at timestamptz DEFAULT (now() + interval '1 day'),
  ADD COLUMN IF NOT EXISTS follow_up_step integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS admin_notes text;

CREATE TABLE public.curator_ambassadors (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  full_name text NOT NULL,
  email text NOT NULL UNIQUE,
  instagram text,
  code text NOT NULL UNIQUE,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT INSERT ON public.curator_ambassadors TO anon, authenticated;
GRANT SELECT, UPDATE, DELETE ON public.curator_ambassadors TO authenticated;
GRANT ALL ON public.curator_ambassadors TO service_role;
ALTER TABLE public.curator_ambassadors ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Anyone can join ambassadors" ON public.curator_ambassadors FOR INSERT TO anon, authenticated
  WITH CHECK (length(full_name) BETWEEN 2 AND 100 AND length(email) BETWEEN 5 AND 255 AND code ~ '^[a-z0-9-]{3,40}$' AND is_active = true);
CREATE POLICY "Admins view ambassadors" ON public.curator_ambassadors FOR SELECT TO authenticated USING (public.has_role(auth.uid(),'admin'));
CREATE POLICY "Admins update ambassadors" ON public.curator_ambassadors FOR UPDATE TO authenticated USING (public.has_role(auth.uid(),'admin'));
CREATE POLICY "Admins delete ambassadors" ON public.curator_ambassadors FOR DELETE TO authenticated USING (public.has_role(auth.uid(),'admin'));

CREATE TABLE public.lead_magnet_signups (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email text NOT NULL,
  full_name text,
  guide text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT INSERT ON public.lead_magnet_signups TO anon, authenticated;
GRANT SELECT, DELETE ON public.lead_magnet_signups TO authenticated;
GRANT ALL ON public.lead_magnet_signups TO service_role;
ALTER TABLE public.lead_magnet_signups ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Anyone can request a guide" ON public.lead_magnet_signups FOR INSERT TO anon, authenticated
  WITH CHECK (length(email) BETWEEN 5 AND 255 AND length(guide) BETWEEN 2 AND 60);
CREATE POLICY "Admins view guide signups" ON public.lead_magnet_signups FOR SELECT TO authenticated USING (public.has_role(auth.uid(),'admin'));
CREATE POLICY "Admins delete guide signups" ON public.lead_magnet_signups FOR DELETE TO authenticated USING (public.has_role(auth.uid(),'admin'));

CREATE OR REPLACE FUNCTION public.ambassador_referral_counts()
RETURNS TABLE(code text, referrals bigint, live bigint)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT a.referral_code, count(*), count(*) FILTER (WHERE a.stage = 'live')
  FROM public.curator_applications a
  WHERE a.referral_code IS NOT NULL AND public.has_role(auth.uid(),'admin')
  GROUP BY a.referral_code
$$;