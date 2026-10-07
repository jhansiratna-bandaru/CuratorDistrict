ALTER TABLE public.products
  ADD COLUMN IF NOT EXISTS printify_enabled boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS printify_blueprint_id integer,
  ADD COLUMN IF NOT EXISTS printify_print_provider_id integer,
  ADD COLUMN IF NOT EXISTS printify_variant_id bigint,
  ADD COLUMN IF NOT EXISTS printify_product_id text,
  ADD COLUMN IF NOT EXISTS allow_custom_design boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS custom_design_note text;

ALTER TABLE public.order_items
  ADD COLUMN IF NOT EXISTS customization jsonb NOT NULL DEFAULT '{}'::jsonb;

ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS printify_order_id text,
  ADD COLUMN IF NOT EXISTS printify_status text;