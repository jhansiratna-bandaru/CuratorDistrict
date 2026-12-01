CREATE OR REPLACE FUNCTION public.public_price_drops(_days integer DEFAULT 30, _limit integer DEFAULT 60)
RETURNS TABLE(product_id uuid, previous_price numeric, current_price numeric, drop_percent numeric, dropped_at timestamptz)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT DISTINCT ON (e.product_id) e.product_id, e.previous_price, e.current_price, e.drop_percent, e.created_at
  FROM public.deal_watchdog_events e
  JOIN public.products p ON p.id = e.product_id AND p.is_hidden = false AND p.expired_at IS NULL
  WHERE e.kind = 'price_drop' AND e.status <> 'dismissed'
    AND e.created_at > now() - make_interval(days => LEAST(GREATEST(_days,1),90))
  ORDER BY e.product_id, e.created_at DESC
  LIMIT LEAST(GREATEST(_limit,1),120);
$$;
GRANT EXECUTE ON FUNCTION public.public_price_drops(integer, integer) TO anon, authenticated, service_role;