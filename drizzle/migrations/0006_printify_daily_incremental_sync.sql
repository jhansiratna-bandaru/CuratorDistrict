ALTER TABLE public.shop_pod_accounts ADD COLUMN daily_sync_enabled boolean NOT NULL DEFAULT true, ADD COLUMN last_sync_at timestamptz, ADD COLUMN last_sync_error text, ADD COLUMN last_sync_imported integer NOT NULL DEFAULT 0, ADD COLUMN sync_started_at timestamptz;
CREATE TABLE public.printify_sync_dispatch (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), account_id uuid NOT NULL REFERENCES public.shop_pod_accounts(id) ON DELETE CASCADE, page integer NOT NULL DEFAULT 1, token uuid NOT NULL DEFAULT gen_random_uuid(), claimed boolean NOT NULL DEFAULT false, created_at timestamptz NOT NULL DEFAULT now());
GRANT ALL ON public.printify_sync_dispatch TO service_role;
ALTER TABLE public.printify_sync_dispatch ENABLE ROW LEVEL SECURITY;
CREATE TABLE public.printify_sync_config (id boolean PRIMARY KEY DEFAULT true CHECK (id), endpoint text NOT NULL);
GRANT ALL ON public.printify_sync_config TO service_role;
ALTER TABLE public.printify_sync_config ENABLE ROW LEVEL SECURITY;
CREATE OR REPLACE FUNCTION public.dispatch_printify_sync(_account_id uuid, _page integer DEFAULT 1) RETURNS bigint LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, net AS $$
DECLARE job public.printify_sync_dispatch; endpoint_url text; request_id bigint;
BEGIN
SELECT endpoint INTO endpoint_url FROM public.printify_sync_config WHERE id = true;
IF endpoint_url IS NULL THEN RAISE EXCEPTION 'Printify daily check is not configured'; END IF;
IF NOT EXISTS (SELECT 1 FROM public.shop_pod_accounts a JOIN public.subadmin_profiles s ON s.user_id=a.owner_id WHERE a.id=_account_id AND a.is_active AND a.provider='printify' AND a.daily_sync_enabled AND s.is_active AND s.store_type='own' AND public.has_role(a.owner_id,'subadmin') AND (coalesce(array_length(s.allowed_pages,1),0)=0 OR 'add'=ANY(s.allowed_pages) OR 'import'=ANY(s.allowed_pages))) THEN RETURN NULL; END IF;
INSERT INTO public.printify_sync_dispatch(account_id,page) VALUES (_account_id,_page) RETURNING * INTO job;
SELECT net.http_post(url:=endpoint_url, headers:=jsonb_build_object('Content-Type','application/json','x-sync-token',job.token::text), body:=jsonb_build_object('job_id',job.id), timeout_milliseconds:=1000) INTO request_id;
RETURN request_id;
END; $$;
REVOKE ALL ON FUNCTION public.dispatch_printify_sync(uuid,integer) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.dispatch_printify_sync(uuid,integer) TO service_role;
CREATE OR REPLACE FUNCTION public.claim_printify_sync(_job_id uuid,_token uuid) RETURNS TABLE(account_id uuid,page integer) LANGUAGE sql SECURITY DEFINER SET search_path=public AS $$ UPDATE public.printify_sync_dispatch SET claimed=true WHERE id=_job_id AND token=_token AND NOT claimed AND created_at>now()-interval '15 minutes' RETURNING account_id,page; $$;
REVOKE ALL ON FUNCTION public.claim_printify_sync(uuid,uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.claim_printify_sync(uuid,uuid) TO service_role;
CREATE OR REPLACE FUNCTION public.run_daily_printify_sync() RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE a record;
BEGIN
DELETE FROM public.printify_sync_dispatch WHERE created_at<now()-interval '2 days';
FOR a IN SELECT id FROM public.shop_pod_accounts WHERE provider='printify' AND is_active AND daily_sync_enabled LOOP
UPDATE public.shop_pod_accounts SET last_sync_imported=0,last_sync_error=NULL,sync_started_at=now() WHERE id=a.id;
PERFORM public.dispatch_printify_sync(a.id,1);
END LOOP;
END; $$;
REVOKE ALL ON FUNCTION public.run_daily_printify_sync() FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.run_daily_printify_sync() TO service_role;