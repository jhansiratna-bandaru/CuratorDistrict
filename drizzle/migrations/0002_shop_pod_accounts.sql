CREATE TABLE public.shop_pod_accounts (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 owner_id uuid NOT NULL,
 provider text NOT NULL CHECK (provider IN ('printify','printful')),
 token_ciphertext text NOT NULL,
 external_shop_id text NOT NULL,
 shop_name text NOT NULL,
 fulfillment_mode text NOT NULL DEFAULT 'draft' CHECK (fulfillment_mode IN ('draft','auto')),
 is_active boolean NOT NULL DEFAULT true,
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(owner_id, provider)
);
GRANT ALL ON public.shop_pod_accounts TO service_role;
REVOKE ALL ON public.shop_pod_accounts FROM anon, authenticated;
ALTER TABLE public.shop_pod_accounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.products ADD COLUMN pod_account_id uuid REFERENCES public.shop_pod_accounts(id), ADD COLUMN pod_external_product_id text, ADD COLUMN pod_external_variant_id text;
CREATE UNIQUE INDEX products_pod_import_unique ON public.products(pod_account_id, pod_external_product_id, pod_external_variant_id) WHERE pod_account_id IS NOT NULL;
CREATE FUNCTION public.protect_pod_import_binding() RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
 IF coalesce(auth.role(),'') <> 'service_role' THEN
  IF TG_OP = 'INSERT' AND NEW.pod_account_id IS NOT NULL THEN RAISE EXCEPTION 'Partner imports must use the import service'; END IF;
  IF TG_OP = 'UPDATE' AND (NEW.pod_account_id IS DISTINCT FROM OLD.pod_account_id OR NEW.pod_external_product_id IS DISTINCT FROM OLD.pod_external_product_id OR NEW.pod_external_variant_id IS DISTINCT FROM OLD.pod_external_variant_id OR (OLD.pod_account_id IS NOT NULL AND (NEW.owner_id IS DISTINCT FROM OLD.owner_id OR NEW.pod_provider IS DISTINCT FROM OLD.pod_provider))) THEN RAISE EXCEPTION 'Partner fulfillment binding cannot be changed'; END IF;
 END IF;
 RETURN NEW;
END; $$;
CREATE TRIGGER protect_pod_import_binding BEFORE INSERT OR UPDATE ON public.products FOR EACH ROW EXECUTE FUNCTION public.protect_pod_import_binding();