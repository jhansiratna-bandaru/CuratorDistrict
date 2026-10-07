CREATE TABLE public.store_social_configs (
  owner_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  api_key text,
  settings jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

GRANT ALL ON public.store_social_configs TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.store_social_configs TO authenticated;

ALTER TABLE public.store_social_configs ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admins manage store social configs"
ON public.store_social_configs FOR ALL TO authenticated
USING (public.has_role(auth.uid(), 'admin'))
WITH CHECK (public.has_role(auth.uid(), 'admin'));

CREATE TRIGGER trg_store_social_configs_updated
BEFORE UPDATE ON public.store_social_configs
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at();