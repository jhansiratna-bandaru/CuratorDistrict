-- 1. Store type on curator shops
ALTER TABLE public.subadmin_profiles
  ADD COLUMN IF NOT EXISTS store_type text NOT NULL DEFAULT 'affiliate';

ALTER TABLE public.products
  ADD COLUMN IF NOT EXISTS store_type text NOT NULL DEFAULT 'affiliate';

-- keep products in sync with their owner's store type
CREATE OR REPLACE FUNCTION public.sync_product_store_type()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.owner_id IS NOT NULL THEN
    SELECT COALESCE(sp.store_type, 'affiliate') INTO NEW.store_type
    FROM public.subadmin_profiles sp WHERE sp.user_id = NEW.owner_id;
    IF NEW.store_type IS NULL THEN NEW.store_type := 'affiliate'; END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_sync_product_store_type ON public.products;
CREATE TRIGGER trg_sync_product_store_type
BEFORE INSERT OR UPDATE OF owner_id ON public.products
FOR EACH ROW EXECUTE FUNCTION public.sync_product_store_type();

-- 2. Shipping zones
CREATE TABLE IF NOT EXISTS public.shipping_zones (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL,
  name text NOT NULL,
  regions text[] NOT NULL DEFAULT '{}',
  postcode_prefixes text[] NOT NULL DEFAULT '{}',
  rate numeric NOT NULL DEFAULT 0,
  free_over numeric,
  eta text,
  is_active boolean NOT NULL DEFAULT true,
  display_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.shipping_zones TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.shipping_zones TO authenticated;
GRANT ALL ON public.shipping_zones TO service_role;
ALTER TABLE public.shipping_zones ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Shipping zones are viewable by everyone"
  ON public.shipping_zones FOR SELECT USING (true);
CREATE POLICY "Owners and admins manage shipping zones"
  ON public.shipping_zones FOR ALL TO authenticated
  USING (owner_id = auth.uid() OR public.has_role(auth.uid(), 'admin'))
  WITH CHECK (owner_id = auth.uid() OR public.has_role(auth.uid(), 'admin'));
CREATE TRIGGER trg_shipping_zones_updated BEFORE UPDATE ON public.shipping_zones
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at();

-- 3. Store settings
CREATE TABLE IF NOT EXISTS public.store_settings (
  owner_id uuid PRIMARY KEY,
  cod_enabled boolean NOT NULL DEFAULT true,
  online_enabled boolean NOT NULL DEFAULT false,
  tax_percent numeric NOT NULL DEFAULT 0,
  handling_fee numeric NOT NULL DEFAULT 0,
  default_rate numeric NOT NULL DEFAULT 0,
  tracking_note text,
  return_policy text,
  support_phone text,
  support_email text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.store_settings TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.store_settings TO authenticated;
GRANT ALL ON public.store_settings TO service_role;
ALTER TABLE public.store_settings ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Store settings are viewable by everyone"
  ON public.store_settings FOR SELECT USING (true);
CREATE POLICY "Owners and admins manage store settings"
  ON public.store_settings FOR ALL TO authenticated
  USING (owner_id = auth.uid() OR public.has_role(auth.uid(), 'admin'))
  WITH CHECK (owner_id = auth.uid() OR public.has_role(auth.uid(), 'admin'));
CREATE TRIGGER trg_store_settings_updated BEFORE UPDATE ON public.store_settings
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at();

-- 4. Orders
CREATE TABLE IF NOT EXISTS public.orders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid,
  user_id uuid,
  order_number text NOT NULL UNIQUE DEFAULT ('CD-' || upper(substr(replace(gen_random_uuid()::text,'-',''),1,8))),
  status text NOT NULL DEFAULT 'pending',
  payment_method text NOT NULL DEFAULT 'cod',
  payment_status text NOT NULL DEFAULT 'unpaid',
  customer_name text NOT NULL,
  customer_email text,
  customer_phone text NOT NULL,
  address_line1 text NOT NULL,
  address_line2 text,
  city text NOT NULL,
  state text,
  postal_code text NOT NULL,
  country text NOT NULL DEFAULT 'IN',
  subtotal numeric NOT NULL DEFAULT 0,
  shipping_fee numeric NOT NULL DEFAULT 0,
  tax numeric NOT NULL DEFAULT 0,
  total numeric NOT NULL DEFAULT 0,
  currency text NOT NULL DEFAULT 'USD',
  shipping_zone_id uuid REFERENCES public.shipping_zones(id) ON DELETE SET NULL,
  tracking_number text,
  tracking_url text,
  carrier text,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT INSERT ON public.orders TO anon;
GRANT SELECT, INSERT, UPDATE ON public.orders TO authenticated;
GRANT ALL ON public.orders TO service_role;
ALTER TABLE public.orders ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Anyone can place an order"
  ON public.orders FOR INSERT WITH CHECK (true);
CREATE POLICY "Owner admin or buyer can view orders"
  ON public.orders FOR SELECT TO authenticated
  USING (owner_id = auth.uid() OR user_id = auth.uid() OR public.has_role(auth.uid(), 'admin'));
CREATE POLICY "Owner or admin can update orders"
  ON public.orders FOR UPDATE TO authenticated
  USING (owner_id = auth.uid() OR public.has_role(auth.uid(), 'admin'))
  WITH CHECK (owner_id = auth.uid() OR public.has_role(auth.uid(), 'admin'));
CREATE TRIGGER trg_orders_updated BEFORE UPDATE ON public.orders
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at();
CREATE INDEX IF NOT EXISTS idx_orders_owner ON public.orders(owner_id, created_at DESC);

-- 5. Order items
CREATE TABLE IF NOT EXISTS public.order_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  product_id uuid REFERENCES public.products(id) ON DELETE SET NULL,
  title text NOT NULL,
  image_url text,
  unit_price numeric NOT NULL DEFAULT 0,
  quantity integer NOT NULL DEFAULT 1,
  line_total numeric NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT INSERT ON public.order_items TO anon;
GRANT SELECT, INSERT ON public.order_items TO authenticated;
GRANT ALL ON public.order_items TO service_role;
ALTER TABLE public.order_items ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Anyone can add items to a new order"
  ON public.order_items FOR INSERT WITH CHECK (true);
CREATE POLICY "Order participants can view items"
  ON public.order_items FOR SELECT TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.orders o
    WHERE o.id = order_id
      AND (o.owner_id = auth.uid() OR o.user_id = auth.uid() OR public.has_role(auth.uid(), 'admin'))
  ));
CREATE INDEX IF NOT EXISTS idx_order_items_order ON public.order_items(order_id);

-- 6. Backfill product store types
UPDATE public.products p
SET store_type = sp.store_type
FROM public.subadmin_profiles sp
WHERE p.owner_id = sp.user_id AND p.store_type IS DISTINCT FROM sp.store_type;