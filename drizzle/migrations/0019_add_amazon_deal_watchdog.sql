CREATE TABLE public.deal_watchdog_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id uuid NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  listing_id uuid NOT NULL REFERENCES public.platform_listings(id) ON DELETE CASCADE,
  kind text NOT NULL CHECK (kind IN ('price_drop', 'out_of_stock', 'back_in_stock')),
  previous_price numeric,
  current_price numeric,
  drop_percent numeric,
  previous_in_stock boolean,
  current_in_stock boolean,
  status text NOT NULL DEFAULT 'new' CHECK (status IN ('new', 'reviewed', 'featured', 'dismissed')),
  created_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT, UPDATE, DELETE ON public.deal_watchdog_events TO authenticated;
GRANT ALL ON public.deal_watchdog_events TO service_role;

ALTER TABLE public.deal_watchdog_events ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admins view deal watchdog events"
ON public.deal_watchdog_events FOR SELECT TO authenticated
USING ((select public.has_role((select auth.uid()), 'admin')));

CREATE POLICY "Admins update deal watchdog events"
ON public.deal_watchdog_events FOR UPDATE TO authenticated
USING ((select public.has_role((select auth.uid()), 'admin')))
WITH CHECK ((select public.has_role((select auth.uid()), 'admin')));

CREATE POLICY "Admins delete deal watchdog events"
ON public.deal_watchdog_events FOR DELETE TO authenticated
USING ((select public.has_role((select auth.uid()), 'admin')));

CREATE INDEX deal_watchdog_events_product_id_idx ON public.deal_watchdog_events(product_id);
CREATE INDEX deal_watchdog_events_listing_id_idx ON public.deal_watchdog_events(listing_id);
CREATE INDEX deal_watchdog_events_created_at_idx ON public.deal_watchdog_events(created_at DESC);
CREATE INDEX deal_watchdog_events_status_created_at_idx ON public.deal_watchdog_events(status, created_at DESC);

INSERT INTO public.admin_settings(key, value)
VALUES ('price_drop_threshold', '15')
ON CONFLICT (key) DO NOTHING;

CREATE OR REPLACE FUNCTION public.record_deal_watchdog_event()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  configured_threshold text;
  threshold numeric := 15;
  drop_pct numeric;
  is_amazon boolean;
BEGIN
  SELECT EXISTS (
    SELECT 1 FROM public.platforms
    WHERE id = NEW.platform_id AND lower(name) LIKE '%amazon%'
  ) INTO is_amazon;

  IF NOT is_amazon THEN
    RETURN NEW;
  END IF;

  IF NEW.price IS NOT NULL AND OLD.price IS NOT NULL AND NEW.price < OLD.price AND OLD.price > 0 THEN
    SELECT value INTO configured_threshold FROM public.admin_settings WHERE key = 'price_drop_threshold';
    IF configured_threshold ~ '^[0-9]+([.][0-9]+)?$' THEN
      threshold := greatest(0, least(100, configured_threshold::numeric));
    END IF;
    drop_pct := round(((OLD.price - NEW.price) / OLD.price) * 100, 2);

    IF drop_pct >= threshold THEN
      INSERT INTO public.deal_watchdog_events (
        product_id, listing_id, kind, previous_price, current_price, drop_percent,
        previous_in_stock, current_in_stock
      ) VALUES (
        NEW.product_id, NEW.id, 'price_drop', OLD.price, NEW.price, drop_pct,
        OLD.in_stock, NEW.in_stock
      );

      UPDATE public.products
      SET tags = array_append(COALESCE(tags, ARRAY[]::text[]), 'Hot Deal')
      WHERE id = NEW.product_id
        AND NOT COALESCE('Hot Deal' = ANY(tags), false);
    END IF;
  END IF;

  IF NEW.in_stock IS DISTINCT FROM OLD.in_stock THEN
    INSERT INTO public.deal_watchdog_events (
      product_id, listing_id, kind, previous_price, current_price,
      previous_in_stock, current_in_stock
    ) VALUES (
      NEW.product_id, NEW.id,
      CASE WHEN NEW.in_stock THEN 'back_in_stock' ELSE 'out_of_stock' END,
      OLD.price, NEW.price, OLD.in_stock, NEW.in_stock
    );
  END IF;

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.record_deal_watchdog_event() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_deal_watchdog ON public.platform_listings;
CREATE TRIGGER trg_deal_watchdog
AFTER UPDATE OF price, in_stock ON public.platform_listings
FOR EACH ROW EXECUTE FUNCTION public.record_deal_watchdog_event();

DROP TRIGGER IF EXISTS trg_deal_watchdog_admin_alert ON public.deal_watchdog_events;
CREATE TRIGGER trg_deal_watchdog_admin_alert
AFTER INSERT ON public.deal_watchdog_events
FOR EACH ROW EXECUTE FUNCTION public.queue_admin_alert('deal_watchdog', 'true');