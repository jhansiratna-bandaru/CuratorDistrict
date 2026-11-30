-- Seller UGC video ads ("Make video ads"). Sellers read their own rows; every write goes
-- through the video-ads / video-ads-worker edge functions (service role), so browsers can
-- never change status, video URLs, approvals or credit records directly.

CREATE TABLE public.video_ad_runs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  seller_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  product_id uuid REFERENCES public.products(id) ON DELETE SET NULL,
  -- draft → angles → setup → awaiting_approval → queued → rendering → review → done | cancelled
  status text NOT NULL DEFAULT 'draft',
  brief jsonb NOT NULL DEFAULT '{}'::jsonb,
  -- research agent output: angle + hook patterns working now for similar products, and sources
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
  admin_approved_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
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
  -- suggested → scripted → queued → rendering → qa → ready → approved → posted
  -- (failed / pulled / remake_requested along the way)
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

-- A stored consent record is required before a seller's face or voice is animated or cloned.
CREATE TABLE public.video_ad_consents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  seller_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  run_id uuid REFERENCES public.video_ad_runs(id) ON DELETE SET NULL,
  face_consent boolean NOT NULL DEFAULT false,
  voice_consent boolean NOT NULL DEFAULT false,
  consent_text text NOT NULL,
  agreed_at timestamptz NOT NULL DEFAULT now()
);

-- Per-seller settings. First run: the admin approves credits and checks every video.
-- Once a run passes, the seller is trusted: later runs start by themselves while the month's
-- ElevenLabs credits stay under the seller's cap, and videos that pass the automatic checks go
-- straight to the seller. Over the cap, the run waits for the admin again.
CREATE TABLE public.video_ad_sellers (
  seller_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  trusted boolean NOT NULL DEFAULT false,
  trusted_at timestamptz,
  trusted_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  -- internal ElevenLabs cost guard
  monthly_credit_cap integer NOT NULL DEFAULT 5000 CHECK (monthly_credit_cap >= 0),
  -- CD credits: 1 video = 1 credit; weekly allowance and max runs per week (weeks start Monday, UTC)
  weekly_video_credits integer NOT NULL DEFAULT 16 CHECK (weekly_video_credits >= 0),
  max_runs_per_week integer NOT NULL DEFAULT 4 CHECK (max_runs_per_week >= 0),
  -- Free period: credits used before this are logged but not billable. NULL = 2 months after the shop opened.
  free_until timestamptz,
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- Every CD credit used or given back, so sellers can be billed or sold credit packs later.
-- credits < 0 = used, credits > 0 = refunded / granted.
CREATE TABLE public.video_ad_credit_ledger (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  seller_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  run_id uuid REFERENCES public.video_ad_runs(id) ON DELETE SET NULL,
  credits integer NOT NULL,
  reason text NOT NULL CHECK (reason IN ('video_run', 'refund', 'grant')),
  -- false during the seller's free period, so it is never charged
  billable boolean NOT NULL DEFAULT true,
  note text,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX idx_video_ad_ledger_seller ON public.video_ad_credit_ledger (seller_id, created_at DESC);

CREATE INDEX idx_video_ad_runs_seller ON public.video_ad_runs (seller_id, created_at DESC);
CREATE INDEX idx_video_ad_runs_status ON public.video_ad_runs (status);
CREATE INDEX idx_video_ad_items_run ON public.video_ad_items (run_id, rank);
CREATE INDEX idx_video_ad_items_queue ON public.video_ad_items (status, created_at);

GRANT SELECT ON public.video_ad_runs, public.video_ad_items, public.video_ad_consents, public.video_ad_sellers, public.video_ad_credit_ledger TO authenticated;
GRANT ALL ON public.video_ad_runs, public.video_ad_items, public.video_ad_consents, public.video_ad_sellers, public.video_ad_credit_ledger TO service_role;

ALTER TABLE public.video_ad_runs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.video_ad_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.video_ad_consents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.video_ad_sellers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.video_ad_credit_ledger ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Sellers read own video ad runs" ON public.video_ad_runs
  FOR SELECT TO authenticated
  USING (seller_id = auth.uid() OR public.has_role(auth.uid(), 'admin'::app_role));

CREATE POLICY "Sellers read own video ad items" ON public.video_ad_items
  FOR SELECT TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.video_ad_runs r
    WHERE r.id = run_id AND (r.seller_id = auth.uid() OR public.has_role(auth.uid(), 'admin'::app_role))
  ));

CREATE POLICY "Sellers read own video ad consents" ON public.video_ad_consents
  FOR SELECT TO authenticated
  USING (seller_id = auth.uid() OR public.has_role(auth.uid(), 'admin'::app_role));

CREATE POLICY "Sellers read own video ad settings" ON public.video_ad_sellers
  FOR SELECT TO authenticated
  USING (seller_id = auth.uid() OR public.has_role(auth.uid(), 'admin'::app_role));

CREATE POLICY "Sellers read own video ad credits" ON public.video_ad_credit_ledger
  FOR SELECT TO authenticated
  USING (seller_id = auth.uid() OR public.has_role(auth.uid(), 'admin'::app_role));

CREATE TRIGGER trg_video_ad_sellers_updated
  BEFORE UPDATE ON public.video_ad_sellers
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at();

CREATE TRIGGER trg_video_ad_runs_updated
  BEFORE UPDATE ON public.video_ad_runs
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at();

CREATE TRIGGER trg_video_ad_items_updated
  BEFORE UPDATE ON public.video_ad_items
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at();

-- Finished videos and covers: public read; only the worker writes (signed upload URLs).
INSERT INTO storage.buckets (id, name, public)
VALUES ('video-ads', 'video-ads', true)
ON CONFLICT (id) DO NOTHING;

CREATE POLICY "Video ads public read"
ON storage.objects FOR SELECT
USING (bucket_id = 'video-ads');

-- Seller uploads (product photos, face photo/selfie clip): private, each seller only in
-- their own folder. The worker reads them through short-lived signed URLs.
INSERT INTO storage.buckets (id, name, public)
VALUES ('video-ads-private', 'video-ads-private', false)
ON CONFLICT (id) DO NOTHING;

CREATE POLICY "Sellers upload own video ad sources"
ON storage.objects FOR INSERT TO authenticated
WITH CHECK (bucket_id = 'video-ads-private' AND (storage.foldername(name))[1] = auth.uid()::text);

CREATE POLICY "Sellers read own video ad sources"
ON storage.objects FOR SELECT TO authenticated
USING (bucket_id = 'video-ads-private' AND (storage.foldername(name))[1] = auth.uid()::text);

CREATE POLICY "Sellers delete own video ad sources"
ON storage.objects FOR DELETE TO authenticated
USING (bucket_id = 'video-ads-private' AND (storage.foldername(name))[1] = auth.uid()::text);
