CREATE TABLE public.reel_jobs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  job_id text NOT NULL UNIQUE,
  conversation_id text,
  workspace text NOT NULL DEFAULT 'Curator District',
  intent text NOT NULL DEFAULT 'create_reel',
  status text NOT NULL DEFAULT 'queued',
  approval_status text NOT NULL DEFAULT 'pending',
  request jsonb NOT NULL DEFAULT '{}'::jsonb,
  make_response jsonb,
  asset_url text,
  hook text,
  caption text,
  error text,
  product_id uuid,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.reel_jobs TO authenticated;
GRANT ALL ON public.reel_jobs TO service_role;

ALTER TABLE public.reel_jobs ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admins manage all reel jobs" ON public.reel_jobs
  FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'admin'))
  WITH CHECK (public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Creators manage their own reel jobs" ON public.reel_jobs
  FOR ALL TO authenticated
  USING (auth.uid() = created_by)
  WITH CHECK (auth.uid() = created_by);

CREATE INDEX idx_reel_jobs_conversation ON public.reel_jobs (conversation_id, created_at DESC);

CREATE TRIGGER trg_reel_jobs_updated
  BEFORE UPDATE ON public.reel_jobs
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at();