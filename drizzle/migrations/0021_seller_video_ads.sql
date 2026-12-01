CREATE TABLE public.video_ad_runs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  seller_id uuid NOT NULL,
  product_id uuid REFERENCES public.products(id) ON DELETE SET NULL,
  status text NOT NULL DEFAULT 'draft',
  brief jsonb NOT NULL DEFAULT '{}'::jsonb,
  research jsonb,
  photo_paths text[] NOT NULL DEFAULT '{}',
  face_choice text CHECK (face_choice IN ('own', 'ai_creator', 'none')),
  avatar_id text,
  face_asset_path text,
  voice_choice text CHECK (voice_choice IN ('stock', 'own_recording', 'clone')),
  music text NOT NULL DEFAULT 'none',
  voice_credit_estimate integer,
  voice_credits_used integer NOT NULL DEFAULT 0,
  admin_approved_at timestamptz,
  admin_approved_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE public.video_ad_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  run_id uuid NOT NULL REFERENCES public.video_ad_runs(id) ON DELETE CASCADE,
  angle_type text NOT NULL,
  card_text text NOT NULL,
  why text,
  rank integer NOT NULL DEFAULT 0,
  picked boolean NOT NULL DEFAULT false,
  custom boolean NOT NULL DEFAULT false,
  script jsonb,
  status text NOT NULL DEFAULT 'suggested',
  video_url text,
  cover_url text,
  duration_seconds numeric,
  caption text,
  remake_count integer NOT NULL DEFAULT 0,
  qa jsonb,
  qa_notes text,
  error text,
  claimed_at timestamptz,
  posted_url text,
  posted_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE public.video_ad_consents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  seller_id uuid NOT NULL,
  run_id uuid REFERENCES public.video_ad_runs(id) ON DELETE SET NULL,
  face_consent boolean NOT NULL DEFAULT false,
  voice_consent boolean NOT NULL DEFAULT false,
  consent_text text NOT NULL,
  agreed_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE public.video_ad_sellers (
  seller_id uuid PRIMARY KEY,
  trusted boolean NOT NULL DEFAULT false,
  trusted_at timestamptz,
  trusted_by uuid,
  monthly_credit_cap integer NOT NULL DEFAULT 5000 CHECK (monthly_credit_cap >= 0),
  weekly_video_credits integer NOT NULL DEFAULT 8 CHECK (weekly_video_credits >= 0),
  max_runs_per_week integer NOT NULL DEFAULT 4 CHECK (max_runs_per_week >= 0),
  free_until timestamptz,
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE public.video_ad_credit_ledger (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  seller_id uuid NOT NULL,
  run_id uuid REFERENCES public.video_ad_runs(id) ON DELETE SET NULL,
  credits integer NOT NULL,
  reason text NOT NULL CHECK (reason IN ('video_run', 'refund', 'grant')),
  billable boolean NOT NULL DEFAULT true,
  note text,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX idx_video_ad_ledger_seller ON public.video_ad_credit_ledger (seller_id, created_at DESC);
CREATE INDEX idx_video_ad_ledger_run ON public.video_ad_credit_ledger (run_id);
CREATE INDEX idx_video_ad_runs_seller ON public.video_ad_runs (seller_id, created_at DESC);
CREATE INDEX idx_video_ad_runs_status ON public.video_ad_runs (status);
CREATE INDEX idx_video_ad_runs_product ON public.video_ad_runs (product_id);
CREATE INDEX idx_video_ad_items_run ON public.video_ad_items (run_id, rank);
CREATE INDEX idx_video_ad_items_queue ON public.video_ad_items (status, created_at);
CREATE INDEX idx_video_ad_consents_seller ON public.video_ad_consents (seller_id);
CREATE INDEX idx_video_ad_consents_run ON public.video_ad_consents (run_id);

GRANT SELECT ON public.video_ad_runs, public.video_ad_items, public.video_ad_consents, public.video_ad_sellers, public.video_ad_credit_ledger TO authenticated;
GRANT ALL ON public.video_ad_runs, public.video_ad_items, public.video_ad_consents, public.video_ad_sellers, public.video_ad_credit_ledger TO service_role;

ALTER TABLE public.video_ad_runs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.video_ad_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.video_ad_consents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.video_ad_sellers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.video_ad_credit_ledger ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Sellers read own video ad runs" ON public.video_ad_runs FOR SELECT TO authenticated
  USING (seller_id = (select auth.uid()) OR (select public.has_role((select auth.uid()), 'admin'::app_role)));
CREATE POLICY "Sellers read own video ad items" ON public.video_ad_items FOR SELECT TO authenticated
  USING (run_id IN (SELECT r.id FROM public.video_ad_runs r WHERE r.seller_id = (select auth.uid())) OR (select public.has_role((select auth.uid()), 'admin'::app_role)));
CREATE POLICY "Sellers read own video ad consents" ON public.video_ad_consents FOR SELECT TO authenticated
  USING (seller_id = (select auth.uid()) OR (select public.has_role((select auth.uid()), 'admin'::app_role)));
CREATE POLICY "Sellers read own video ad settings" ON public.video_ad_sellers FOR SELECT TO authenticated
  USING (seller_id = (select auth.uid()) OR (select public.has_role((select auth.uid()), 'admin'::app_role)));
CREATE POLICY "Sellers read own video ad credits" ON public.video_ad_credit_ledger FOR SELECT TO authenticated
  USING (seller_id = (select auth.uid()) OR (select public.has_role((select auth.uid()), 'admin'::app_role)));

CREATE TRIGGER trg_video_ad_sellers_updated BEFORE UPDATE ON public.video_ad_sellers FOR EACH ROW EXECUTE FUNCTION public.update_updated_at();
CREATE TRIGGER trg_video_ad_runs_updated BEFORE UPDATE ON public.video_ad_runs FOR EACH ROW EXECUTE FUNCTION public.update_updated_at();
CREATE TRIGGER trg_video_ad_items_updated BEFORE UPDATE ON public.video_ad_items FOR EACH ROW EXECUTE FUNCTION public.update_updated_at();

CREATE POLICY "Sellers upload own video ad sources" ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'video-ads-private' AND (storage.foldername(name))[1] = (select auth.uid())::text);
CREATE POLICY "Sellers read own video ad sources" ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'video-ads-private' AND (storage.foldername(name))[1] = (select auth.uid())::text);
CREATE POLICY "Sellers delete own video ad sources" ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id = 'video-ads-private' AND (storage.foldername(name))[1] = (select auth.uid())::text);