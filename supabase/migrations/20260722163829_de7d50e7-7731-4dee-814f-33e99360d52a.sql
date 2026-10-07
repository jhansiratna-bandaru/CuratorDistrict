
-- Backfill: assign any admin-created (owner_id NULL) or admin-owned products to ShopNyraHomeCo
UPDATE public.products
SET owner_id = 'cdc00c8a-03ca-4f43-92a9-7253a93df0e0'
WHERE owner_id IS NULL
   OR owner_id = 'bd583eed-93bf-4227-816c-31ed8f21a019';

-- Collections: per-shop grouping of products (like categories, but shop-scoped)
CREATE TABLE public.collections (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  owner_id UUID NOT NULL,
  name TEXT NOT NULL,
  slug TEXT NOT NULL,
  description TEXT,
  cover_url TEXT,
  display_order INTEGER NOT NULL DEFAULT 0,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (owner_id, slug)
);

GRANT SELECT ON public.collections TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.collections TO authenticated;
GRANT ALL ON public.collections TO service_role;

ALTER TABLE public.collections ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Anyone can view active collections"
  ON public.collections FOR SELECT
  USING (is_active = true OR auth.uid() = owner_id OR public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Owner or admin can insert collections"
  ON public.collections FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = owner_id OR public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Owner or admin can update collections"
  ON public.collections FOR UPDATE TO authenticated
  USING (auth.uid() = owner_id OR public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Owner or admin can delete collections"
  ON public.collections FOR DELETE TO authenticated
  USING (auth.uid() = owner_id OR public.has_role(auth.uid(), 'admin'));

CREATE TRIGGER collections_updated_at
  BEFORE UPDATE ON public.collections
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at();

-- Join table: many products to many collections
CREATE TABLE public.product_collections (
  product_id UUID NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  collection_id UUID NOT NULL REFERENCES public.collections(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (product_id, collection_id)
);

GRANT SELECT ON public.product_collections TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.product_collections TO authenticated;
GRANT ALL ON public.product_collections TO service_role;

ALTER TABLE public.product_collections ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Anyone can view product-collection links"
  ON public.product_collections FOR SELECT USING (true);

CREATE POLICY "Collection owner or admin can insert"
  ON public.product_collections FOR INSERT TO authenticated
  WITH CHECK (
    EXISTS (SELECT 1 FROM public.collections c WHERE c.id = collection_id AND (c.owner_id = auth.uid() OR public.has_role(auth.uid(), 'admin')))
  );

CREATE POLICY "Collection owner or admin can delete"
  ON public.product_collections FOR DELETE TO authenticated
  USING (
    EXISTS (SELECT 1 FROM public.collections c WHERE c.id = collection_id AND (c.owner_id = auth.uid() OR public.has_role(auth.uid(), 'admin')))
  );
