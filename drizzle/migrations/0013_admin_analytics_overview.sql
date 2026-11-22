ALTER TABLE public.page_views ADD COLUMN IF NOT EXISTS is_heartbeat boolean NOT NULL DEFAULT false;
CREATE INDEX IF NOT EXISTS idx_affiliate_clicks_clicked_at ON public.affiliate_clicks (clicked_at DESC);
CREATE INDEX IF NOT EXISTS idx_page_views_session_path ON public.page_views (session_id, path, created_at);

INSERT INTO public.admin_settings (key, value)
SELECT 'main_shop_slug', 'shopnyrahomeco'
WHERE NOT EXISTS (SELECT 1 FROM public.admin_settings WHERE key = 'main_shop_slug')
  AND EXISTS (SELECT 1 FROM public.subadmin_profiles WHERE shop_slug = 'shopnyrahomeco');

CREATE OR REPLACE FUNCTION public.admin_analytics_overview(_from timestamptz, _to timestamptz)
RETURNS jsonb
LANGUAGE plpgsql
STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  f timestamptz := _from;
  t timestamptz := coalesce(_to, now());
  span interval;
  pf timestamptz;
  bucket text;
  result jsonb;
BEGIN
  IF auth.uid() IS NULL OR NOT public.has_role(auth.uid(), 'admin') THEN
    RAISE EXCEPTION 'Admin access required';
  END IF;
  IF f IS NULL OR f < timestamptz '2020-01-01' THEN
    f := coalesce(least((SELECT min(clicked_at) FROM affiliate_clicks), (SELECT min(created_at) FROM page_views)), t - interval '30 days');
  END IF;
  IF t <= f THEN t := f + interval '1 day'; END IF;
  span := t - f;
  pf := f - span;
  bucket := CASE WHEN span > interval '120 days' THEN 'week' ELSE 'day' END;

  WITH v AS (
    SELECT session_id, path, device, country_code, referrer, created_at,
           lag(created_at) OVER (PARTITION BY session_id, path ORDER BY created_at) AS prev_at
    FROM page_views
    WHERE created_at >= pf - interval '2 minutes' AND created_at < t AND NOT is_heartbeat
  ), views AS (
    SELECT * FROM v WHERE created_at >= pf AND (prev_at IS NULL OR created_at - prev_at > interval '75 seconds')
  ), cv AS (SELECT * FROM views WHERE created_at >= f),
  c AS (
    SELECT ac.clicked_at, ac.country_code, ac.category_name, pl.price, pf2.name AS platform,
           pr.id AS product_id, pr.title, pr.image_url, pr.owner_id, cat.name AS cat_name
    FROM affiliate_clicks ac
    LEFT JOIN platform_listings pl ON pl.id = ac.listing_id
    LEFT JOIN platforms pf2 ON pf2.id = pl.platform_id
    LEFT JOIN products pr ON pr.id = coalesce(ac.product_id, pl.product_id)
    LEFT JOIN categories cat ON cat.id = pr.category_id
    WHERE ac.clicked_at >= pf AND ac.clicked_at < t
  ), cc AS (SELECT * FROM c WHERE clicked_at >= f),
  series AS (SELECT generate_series(date_trunc(bucket, f), t, ('1 ' || bucket)::interval) AS b)
  SELECT jsonb_build_object(
    'from', f, 'to', t, 'bucket', bucket,
    'clicks', (SELECT count(*) FROM cc),
    'prev_clicks', (SELECT count(*) FROM c WHERE clicked_at < f),
    'views', (SELECT count(*) FROM cv),
    'prev_views', (SELECT count(*) FROM views WHERE created_at < f),
    'visitors', (SELECT count(DISTINCT session_id) FROM cv),
    'prev_visitors', (SELECT count(DISTINCT session_id) FROM views WHERE created_at < f),
    'clicked_value', (SELECT coalesce(sum(price), 0) FROM cc),
    'live_visitors', (SELECT count(DISTINCT session_id) FROM page_views WHERE created_at >= now() - interval '5 minutes'),
    'series', (SELECT coalesce(jsonb_agg(jsonb_build_object(
        'date', s.b,
        'clicks', (SELECT count(*) FROM cc WHERE date_trunc(bucket, cc.clicked_at) = s.b),
        'views', (SELECT count(*) FROM cv WHERE date_trunc(bucket, cv.created_at) = s.b),
        'visitors', (SELECT count(DISTINCT session_id) FROM cv WHERE date_trunc(bucket, cv.created_at) = s.b)
      ) ORDER BY s.b), '[]'::jsonb) FROM series s),
    'top_products', (SELECT coalesce(jsonb_agg(x), '[]'::jsonb) FROM (
        SELECT product_id AS id, coalesce(title, 'Removed product') AS title, image_url, count(*) AS clicks, coalesce(sum(price), 0) AS value
        FROM cc GROUP BY product_id, title, image_url ORDER BY count(*) DESC LIMIT 10) x),
    'platforms', (SELECT coalesce(jsonb_agg(x), '[]'::jsonb) FROM (
        SELECT coalesce(platform, 'Unknown') AS label, count(*) AS value FROM cc GROUP BY 1 ORDER BY 2 DESC LIMIT 8) x),
    'categories', (SELECT coalesce(jsonb_agg(x), '[]'::jsonb) FROM (
        SELECT coalesce(nullif(category_name, ''), cat_name, 'Uncategorized') AS label, count(*) AS value FROM cc GROUP BY 1 ORDER BY 2 DESC LIMIT 8) x),
    'click_countries', (SELECT coalesce(jsonb_agg(x), '[]'::jsonb) FROM (
        SELECT coalesce(nullif(country_code, ''), '—') AS label, count(*) AS value FROM cc GROUP BY 1 ORDER BY 2 DESC LIMIT 10) x),
    'shops', (SELECT coalesce(jsonb_agg(x), '[]'::jsonb) FROM (
        SELECT coalesce(sp.display_name, sp.shop_slug, 'Unassigned') AS label, count(*) AS value
        FROM cc LEFT JOIN subadmin_profiles sp ON sp.user_id = cc.owner_id GROUP BY 1 ORDER BY 2 DESC LIMIT 8) x),
    'top_pages', (SELECT coalesce(jsonb_agg(x), '[]'::jsonb) FROM (
        SELECT path AS label, count(*) AS value, count(DISTINCT session_id) AS visitors FROM cv GROUP BY 1 ORDER BY 2 DESC LIMIT 10) x),
    'countries', (SELECT coalesce(jsonb_agg(x), '[]'::jsonb) FROM (
        SELECT coalesce(nullif(country_code, ''), '—') AS label, count(DISTINCT session_id) AS value FROM cv GROUP BY 1 ORDER BY 2 DESC LIMIT 10) x),
    'devices', (SELECT coalesce(jsonb_agg(x), '[]'::jsonb) FROM (
        SELECT coalesce(device, 'unknown') AS label, count(DISTINCT session_id) AS value FROM cv GROUP BY 1 ORDER BY 2 DESC) x),
    'referrers', (SELECT coalesce(jsonb_agg(x), '[]'::jsonb) FROM (
        SELECT coalesce(substring(referrer FROM '^https?://(?:www\.)?([^/:?#]+)'), 'Direct') AS label, count(DISTINCT session_id) AS value
        FROM cv WHERE referrer IS NULL OR referrer !~* 'lovable\.(dev|app)'
        GROUP BY 1 ORDER BY 2 DESC LIMIT 8) x),
    'business', jsonb_build_object(
        'new_applications', (SELECT count(*) FROM curator_applications WHERE created_at >= f AND created_at < t),
        'pending_applications', (SELECT count(*) FROM curator_applications WHERE status = 'pending'),
        'new_subscribers', (SELECT count(*) FROM email_subscribers WHERE created_at >= f AND created_at < t),
        'orders', (SELECT count(*) FROM orders WHERE created_at >= f AND created_at < t),
        'paid_orders', (SELECT count(*) FROM orders WHERE created_at >= f AND created_at < t AND payment_status = 'paid'),
        'awaiting_shipment', (SELECT count(*) FROM orders WHERE payment_status = 'paid' AND status IN ('confirmed','packed')),
        'revenue', (SELECT coalesce(jsonb_agg(x), '[]'::jsonb) FROM (
            SELECT currency, sum(total) AS total FROM orders WHERE created_at >= f AND created_at < t AND payment_status = 'paid' GROUP BY currency) x),
        'deep_link_clicks', (SELECT coalesce(sum(clicks), 0) FROM deep_links),
        'active_shops', (SELECT count(*) FROM subadmin_profiles WHERE is_active),
        'products', (SELECT count(*) FROM products WHERE pod_group_id IS NULL AND NOT is_hidden),
        'hidden_products', (SELECT count(*) FROM products WHERE is_hidden)
    )
  ) INTO result;
  RETURN result;
END $$;

REVOKE ALL ON FUNCTION public.admin_analytics_overview(timestamptz, timestamptz) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_analytics_overview(timestamptz, timestamptz) TO authenticated;