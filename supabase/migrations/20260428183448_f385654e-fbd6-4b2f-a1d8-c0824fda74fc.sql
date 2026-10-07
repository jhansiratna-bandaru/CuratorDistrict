
-- Record a price_history row whenever a listing's price changes
CREATE OR REPLACE FUNCTION public.record_price_change()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF (TG_OP = 'INSERT') OR (NEW.price IS DISTINCT FROM OLD.price) THEN
    INSERT INTO public.price_history (listing_id, price, recorded_at)
    VALUES (NEW.id, NEW.price, now());
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_record_price_change ON public.platform_listings;
CREATE TRIGGER trg_record_price_change
AFTER INSERT OR UPDATE OF price ON public.platform_listings
FOR EACH ROW
EXECUTE FUNCTION public.record_price_change();

-- Seed today's price for all listings that don't have a recent entry
INSERT INTO public.price_history (listing_id, price, recorded_at)
SELECT l.id, l.price, now()
FROM public.platform_listings l
WHERE NOT EXISTS (
  SELECT 1 FROM public.price_history h
  WHERE h.listing_id = l.id
    AND h.recorded_at > now() - interval '6 hours'
);
