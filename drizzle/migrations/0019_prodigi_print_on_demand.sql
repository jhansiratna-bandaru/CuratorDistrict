-- Prodigi print-on-demand (wall art, canvas, framed prints).
-- A product stores its Prodigi SKU plus required options as one string,
-- e.g. GLOBAL-FRA-CAN-16X20?color=black&wrap=White
ALTER TABLE public.products ADD COLUMN IF NOT EXISTS prodigi_sku text;
ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS prodigi_order_id text,
  ADD COLUMN IF NOT EXISTS prodigi_status text;
CREATE UNIQUE INDEX IF NOT EXISTS orders_prodigi_order_id_key ON public.orders (prodigi_order_id) WHERE prodigi_order_id IS NOT NULL;

-- Allow Prodigi items on the admin-approved blank list.
ALTER TABLE public.pod_blanks DROP CONSTRAINT IF EXISTS pod_blanks_provider_check;
ALTER TABLE public.pod_blanks ADD CONSTRAINT pod_blanks_provider_check CHECK (provider IN ('printify','printful','prodigi'));
