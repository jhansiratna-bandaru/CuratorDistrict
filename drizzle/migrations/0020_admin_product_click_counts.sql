-- Per-product shopper click counts for the admin Click analytics page.
-- Admin, shop-owner and bot clicks are no longer recorded (see the track-click
-- function); older bot clicks are left out here by their user agent.
CREATE INDEX IF NOT EXISTS idx_affiliate_clicks_product_clicked_at
  ON public.affiliate_clicks (product_id, clicked_at DESC);

CREATE OR REPLACE FUNCTION public.admin_product_click_counts(_search text DEFAULT NULL, _limit integer DEFAULT 500)
RETURNS TABLE (
  product_id uuid,
  title text,
  image_url text,
  shop text,
  clicks_7d bigint,
  clicks_30d bigint,
  clicks_total bigint,
  last_click timestamptz
)
LANGUAGE plpgsql
STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $$
BEGIN
  IF auth.uid() IS NULL OR NOT public.has_role(auth.uid(), 'admin') THEN
    RAISE EXCEPTION 'Admin access required';
  END IF;

  RETURN QUERY
  WITH c AS (
    SELECT coalesce(ac.product_id, pl.product_id) AS pid, ac.clicked_at
    FROM affiliate_clicks ac
    LEFT JOIN platform_listings pl ON pl.id = ac.listing_id
    WHERE ac.user_agent IS NOT NULL
      AND ac.user_agent !~* 'bot|crawl|spider|slurp|facebookexternalhit|lighthouse|pagespeed|headless|phantom|puppeteer|playwright|selenium|python-requests|curl/|wget|httpclient|okhttp|axios|node-fetch|go-http|java/'
  ), agg AS (
    SELECT pid,
           count(*) FILTER (WHERE clicked_at >= now() - interval '7 days') AS d7,
           count(*) FILTER (WHERE clicked_at >= now() - interval '30 days') AS d30,
           count(*) AS total,
           max(clicked_at) AS last_at
    FROM c WHERE pid IS NOT NULL GROUP BY pid
  )
  SELECT a.pid, coalesce(pr.title, 'Removed product'), pr.image_url,
         coalesce(sp.display_name, sp.shop_slug, 'Curator District'),
         a.d7, a.d30, a.total, a.last_at
  FROM agg a
  LEFT JOIN products pr ON pr.id = a.pid
  LEFT JOIN subadmin_profiles sp ON sp.user_id = pr.owner_id
  WHERE _search IS NULL OR btrim(_search) = '' OR pr.title ILIKE '%' || btrim(_search) || '%'
  ORDER BY a.d30 DESC, a.total DESC, a.last_at DESC
  LIMIT greatest(1, least(coalesce(_limit, 500), 2000));
END $$;

REVOKE ALL ON FUNCTION public.admin_product_click_counts(text, integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_product_click_counts(text, integer) TO authenticated;
