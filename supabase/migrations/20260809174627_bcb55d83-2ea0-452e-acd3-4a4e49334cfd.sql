-- CD Ad Studio: projects/scenes/storyboards/animatics + credits

CREATE TABLE IF NOT EXISTS public.projects (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid(),
  name text NOT NULL DEFAULT 'Untitled',
  visual_style text DEFAULT 'cinematic_realistic',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.projects TO authenticated, service_role;
ALTER TABLE public.projects ENABLE ROW LEVEL SECURITY;
CREATE POLICY "own studio projects" ON public.projects FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

CREATE TABLE IF NOT EXISTS public.scenes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id uuid REFERENCES public.projects(id) ON DELETE CASCADE,
  scene_number int,
  slugline text,
  description text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.scenes TO authenticated, service_role;
ALTER TABLE public.scenes ENABLE ROW LEVEL SECURITY;
CREATE POLICY "own scenes" ON public.scenes FOR ALL
  USING (EXISTS (SELECT 1 FROM public.projects p WHERE p.id = scenes.project_id AND p.user_id = auth.uid()))
  WITH CHECK (EXISTS (SELECT 1 FROM public.projects p WHERE p.id = scenes.project_id AND p.user_id = auth.uid()));

CREATE TABLE IF NOT EXISTS public.storyboards (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  scene_id uuid REFERENCES public.scenes(id) ON DELETE CASCADE,
  image_url text,
  action text,
  shot_type text,
  camera_angle text,
  mood text,
  lighting text,
  sort_order int DEFAULT 0,
  review_status text DEFAULT 'approved',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.storyboards TO authenticated, service_role;
ALTER TABLE public.storyboards ENABLE ROW LEVEL SECURITY;
CREATE POLICY "own storyboards" ON public.storyboards FOR ALL
  USING (EXISTS (SELECT 1 FROM public.scenes s JOIN public.projects p ON p.id = s.project_id WHERE s.id = storyboards.scene_id AND p.user_id = auth.uid()))
  WITH CHECK (EXISTS (SELECT 1 FROM public.scenes s JOIN public.projects p ON p.id = s.project_id WHERE s.id = storyboards.scene_id AND p.user_id = auth.uid()));

CREATE TABLE IF NOT EXISTS public.animatics (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid DEFAULT auth.uid(),
  project_id uuid,
  scene_id uuid,
  title text,
  status text NOT NULL DEFAULT 'generating',
  video_url text,
  thumbnail_url text,
  audio_track_url text,
  duration_seconds numeric,
  frame_timings jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.animatics TO authenticated, service_role;
ALTER TABLE public.animatics ENABLE ROW LEVEL SECURITY;
CREATE POLICY "authenticated read animatics" ON public.animatics FOR SELECT TO authenticated USING (true);
CREATE POLICY "authenticated insert animatics" ON public.animatics FOR INSERT TO authenticated WITH CHECK (true);
CREATE POLICY "authenticated update animatics" ON public.animatics FOR UPDATE TO authenticated USING (true);
CREATE POLICY "authenticated delete animatics" ON public.animatics FOR DELETE TO authenticated USING (user_id = auth.uid() OR user_id IS NULL);

CREATE TABLE IF NOT EXISTS public.user_credits (
  user_id uuid PRIMARY KEY,
  balance int NOT NULL DEFAULT 1000,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE ON public.user_credits TO authenticated, service_role;
ALTER TABLE public.user_credits ENABLE ROW LEVEL SECURITY;
CREATE POLICY "read own credits" ON public.user_credits FOR SELECT TO authenticated USING (auth.uid() = user_id);

CREATE TABLE IF NOT EXISTS public.credit_transactions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  delta int NOT NULL,
  reason text,
  generation_id uuid,
  meta jsonb DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT ON public.credit_transactions TO authenticated, service_role;
ALTER TABLE public.credit_transactions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "read own credit tx" ON public.credit_transactions FOR SELECT TO authenticated USING (auth.uid() = user_id);

CREATE TABLE IF NOT EXISTS public.feature_credit_costs (
  feature text PRIMARY KEY,
  cost int NOT NULL DEFAULT 1,
  label text,
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.feature_credit_costs TO anon, authenticated, service_role;
GRANT INSERT, UPDATE ON public.feature_credit_costs TO service_role;
ALTER TABLE public.feature_credit_costs ENABLE ROW LEVEL SECURITY;
CREATE POLICY "read costs" ON public.feature_credit_costs FOR SELECT USING (true);

INSERT INTO public.feature_credit_costs (feature, cost, label) VALUES
  ('canvas-image', 2, 'Canvas image generation'),
  ('canvas-image-edit', 3, 'Spatial camera edit'),
  ('previz-video', 20, 'Previz video generation')
ON CONFLICT (feature) DO NOTHING;

CREATE OR REPLACE FUNCTION public.spend_credits(
  _user_id uuid,
  _amount int,
  _generation_id uuid DEFAULT NULL,
  _meta jsonb DEFAULT '{}'::jsonb
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _balance int;
BEGIN
  INSERT INTO public.user_credits (user_id) VALUES (_user_id)
  ON CONFLICT (user_id) DO NOTHING;

  SELECT balance INTO _balance FROM public.user_credits WHERE user_id = _user_id FOR UPDATE;

  IF _balance IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'balance', 0, 'error', 'no_wallet');
  END IF;

  IF _balance < _amount THEN
    RETURN jsonb_build_object('ok', false, 'balance', _balance, 'error', 'insufficient_credits');
  END IF;

  UPDATE public.user_credits
    SET balance = balance - _amount, updated_at = now()
    WHERE user_id = _user_id
    RETURNING balance INTO _balance;

  INSERT INTO public.credit_transactions (user_id, delta, reason, generation_id, meta)
  VALUES (_user_id, -_amount, 'spend', _generation_id, COALESCE(_meta, '{}'::jsonb));

  RETURN jsonb_build_object('ok', true, 'balance', _balance);
END;
$$;

GRANT EXECUTE ON FUNCTION public.spend_credits(uuid, int, uuid, jsonb) TO authenticated, service_role;

INSERT INTO public.user_credits (user_id)
SELECT id FROM auth.users
ON CONFLICT (user_id) DO NOTHING;
