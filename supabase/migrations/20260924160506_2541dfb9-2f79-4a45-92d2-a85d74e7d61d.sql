CREATE TABLE public.maintenance_control (
  singleton boolean PRIMARY KEY DEFAULT true CHECK (singleton),
  enabled boolean NOT NULL DEFAULT false,
  contact text,
  updated_by uuid,
  updated_at timestamp with time zone NOT NULL DEFAULT now()
);

GRANT SELECT ON public.maintenance_control TO anon, authenticated;
GRANT UPDATE ON public.maintenance_control TO authenticated;
GRANT ALL ON public.maintenance_control TO service_role;

ALTER TABLE public.maintenance_control ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Anyone can read maintenance status"
ON public.maintenance_control
FOR SELECT
TO anon, authenticated
USING (true);

CREATE POLICY "Administrators can update maintenance status"
ON public.maintenance_control
FOR UPDATE
TO authenticated
USING (public.has_role(auth.uid(), 'admin'))
WITH CHECK (public.has_role(auth.uid(), 'admin'));

CREATE OR REPLACE FUNCTION public.is_maintenance_enabled()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE((SELECT enabled FROM public.maintenance_control WHERE singleton = true), false)
$$;

REVOKE ALL ON FUNCTION public.is_maintenance_enabled() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_maintenance_enabled() TO anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION public.can_access_during_maintenance()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT NOT public.is_maintenance_enabled()
    OR (auth.uid() IS NOT NULL AND public.has_role(auth.uid(), 'admin'))
$$;

REVOKE ALL ON FUNCTION public.can_access_during_maintenance() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.can_access_during_maintenance() TO anon, authenticated, service_role;

DO $$
DECLARE
  target record;
BEGIN
  FOR target IN
    SELECT c.relname AS table_name
    FROM pg_class c
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public'
      AND c.relkind = 'r'
      AND c.relrowsecurity = true
      AND c.relname <> 'maintenance_control'
  LOOP
    EXECUTE format(
      'CREATE POLICY %I ON public.%I AS RESTRICTIVE FOR ALL TO anon, authenticated USING (public.can_access_during_maintenance()) WITH CHECK (public.can_access_during_maintenance())',
      'Maintenance lock',
      target.table_name
    );
  END LOOP;
END
$$;

CREATE TRIGGER maintenance_control_updated_at
BEFORE UPDATE ON public.maintenance_control
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at();