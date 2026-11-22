ALTER TABLE public.products ADD COLUMN pod_group_id uuid REFERENCES public.products(id) ON DELETE CASCADE;
ALTER TABLE public.products ADD COLUMN pod_variant_title text;
CREATE INDEX products_pod_group_idx ON public.products(pod_group_id);
WITH grouped AS (
 SELECT id, first_value(id) OVER (PARTITION BY pod_account_id,pod_external_product_id ORDER BY created_at,id) root_id
 FROM public.products WHERE pod_provider='printify' AND pod_account_id IS NOT NULL AND pod_external_product_id IS NOT NULL
)
UPDATE public.products p SET pod_group_id = CASE WHEN p.id=g.root_id THEN NULL ELSE g.root_id END,
 pod_variant_title=coalesce(nullif(substring(p.title from ' — (.*)$'),''),p.pod_external_variant_id)
FROM grouped g WHERE p.id=g.id;
CREATE OR REPLACE FUNCTION public.group_printify_import_variant() RETURNS trigger LANGUAGE plpgsql SET search_path=public AS $$
DECLARE parent public.products;
BEGIN
 IF coalesce(auth.role(),'') <> 'service_role' THEN
  IF TG_OP='INSERT' AND (NEW.pod_group_id IS NOT NULL OR NEW.pod_variant_title IS NOT NULL) THEN RAISE EXCEPTION 'Partner grouping must use the import service'; END IF;
  IF TG_OP='UPDATE' AND (NEW.pod_group_id IS DISTINCT FROM OLD.pod_group_id OR NEW.pod_variant_title IS DISTINCT FROM OLD.pod_variant_title) THEN RAISE EXCEPTION 'Partner grouping cannot be changed'; END IF;
 END IF;
 IF TG_OP='INSERT' AND NEW.pod_provider='printify' AND NEW.pod_account_id IS NOT NULL THEN
  PERFORM pg_advisory_xact_lock(hashtextextended(NEW.pod_account_id::text || ':' || NEW.pod_external_product_id,0));
  SELECT * INTO parent FROM public.products WHERE pod_account_id=NEW.pod_account_id AND pod_external_product_id=NEW.pod_external_product_id AND pod_group_id IS NULL ORDER BY created_at,id LIMIT 1;
  NEW.pod_group_id=parent.id;
  NEW.pod_variant_title=coalesce(NEW.pod_variant_title,nullif(substring(NEW.title from ' — (.*)$'),''),NEW.pod_external_variant_id);
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER group_printify_import_variant BEFORE INSERT OR UPDATE ON public.products FOR EACH ROW EXECUTE FUNCTION public.group_printify_import_variant();
COMMENT ON COLUMN public.products.pod_group_id IS 'Printify variant child references its visible catalogue parent; original rows preserve order and fulfillment IDs.';