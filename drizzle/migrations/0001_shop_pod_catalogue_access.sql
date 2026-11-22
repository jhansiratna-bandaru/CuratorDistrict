ALTER TABLE public.subadmin_profiles ADD COLUMN pod_catalogue_mode text NOT NULL DEFAULT 'approved' CHECK (pod_catalogue_mode IN ('approved', 'all'));
CREATE OR REPLACE FUNCTION public.guard_pod_catalogue_mode() RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
 IF (TG_OP = 'INSERT' AND NEW.pod_catalogue_mode <> 'approved') OR (TG_OP = 'UPDATE' AND NEW.pod_catalogue_mode IS DISTINCT FROM OLD.pod_catalogue_mode) THEN
  IF current_user NOT IN ('postgres', 'service_role') AND coalesce(auth.role(), '') <> 'service_role' AND NOT coalesce(public.has_role(auth.uid(), 'admin'), false) THEN
   RAISE EXCEPTION 'Only administrators can change shop catalogue access';
  END IF;
 END IF;
 RETURN NEW;
END;
$$;
CREATE TRIGGER guard_pod_catalogue_mode BEFORE INSERT OR UPDATE ON public.subadmin_profiles FOR EACH ROW EXECUTE FUNCTION public.guard_pod_catalogue_mode();