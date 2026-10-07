create or replace function public.get_product_reach(days integer default 30)
returns table(product_id uuid, clicks bigint)
language sql
stable
security definer
set search_path = public
as $$
  select ac.product_id, count(*)::bigint as clicks
  from public.affiliate_clicks ac
  where ac.product_id is not null
    and ac.clicked_at >= now() - make_interval(days => greatest(1, least(days, 365)))
  group by ac.product_id
  order by clicks desc
  limit 200
$$;

grant execute on function public.get_product_reach(integer) to anon, authenticated;