CREATE OR REPLACE FUNCTION public.sync_product_store_type()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  _st text;
BEGIN
  IF NEW.owner_id IS NOT NULL THEN
    SELECT sp.store_type INTO _st
    FROM public.subadmin_profiles sp
    WHERE sp.user_id = NEW.owner_id;

    IF _st IS NOT NULL THEN
      NEW.store_type := _st;
    END IF;
  END IF;

  IF NEW.store_type IS NULL THEN
    NEW.store_type := 'affiliate';
  END IF;

  RETURN NEW;
END;
$function$;