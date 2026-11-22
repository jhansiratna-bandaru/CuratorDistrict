CREATE OR REPLACE FUNCTION public.dispatch_printify_sync(_account_id uuid, _page integer DEFAULT 1) RETURNS bigint LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, net AS $$
DECLARE job public.printify_sync_dispatch; endpoint_url text; request_id bigint;
BEGIN
SELECT endpoint INTO endpoint_url FROM public.printify_sync_config WHERE id = true;
IF endpoint_url IS NULL THEN RAISE EXCEPTION 'Printify daily check is not configured'; END IF;
IF NOT EXISTS (SELECT 1 FROM public.shop_pod_accounts a JOIN public.subadmin_profiles s ON s.user_id=a.owner_id WHERE a.id=_account_id AND a.is_active AND a.provider='printify' AND s.is_active AND s.store_type='own' AND public.has_role(a.owner_id,'subadmin') AND (coalesce(array_length(s.allowed_pages,1),0)=0 OR 'add'=ANY(s.allowed_pages) OR 'import'=ANY(s.allowed_pages))) THEN RAISE EXCEPTION 'Import access is disabled'; END IF;
INSERT INTO public.printify_sync_dispatch(account_id,page) VALUES (_account_id,_page) RETURNING * INTO job;
SELECT net.http_post(url:=endpoint_url, headers:=jsonb_build_object('Content-Type','application/json','x-sync-token',job.token::text), body:=jsonb_build_object('job_id',job.id), timeout_milliseconds:=10000) INTO request_id;
RETURN request_id;
END; $$;
REVOKE ALL ON FUNCTION public.dispatch_printify_sync(uuid,integer) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.dispatch_printify_sync(uuid,integer) TO service_role;