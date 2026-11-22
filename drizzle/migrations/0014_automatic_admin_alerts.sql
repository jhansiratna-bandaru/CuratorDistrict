CREATE TABLE public.admin_alert_config (
  id boolean PRIMARY KEY DEFAULT true CHECK (id),
  endpoint text
);
GRANT ALL ON public.admin_alert_config TO service_role;
ALTER TABLE public.admin_alert_config ENABLE ROW LEVEL SECURITY;
INSERT INTO public.admin_alert_config (id, endpoint)
VALUES (true, 'https://enynfmlvgwnnnoveovni.supabase.co/functions/v1/admin-alerts')
ON CONFLICT (id) DO NOTHING;

CREATE TABLE public.admin_alert_dispatch (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  token uuid NOT NULL DEFAULT gen_random_uuid(),
  claimed boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.admin_alert_dispatch TO service_role;
ALTER TABLE public.admin_alert_dispatch ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.admin_alert_log (
  event_key text PRIMARY KEY,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.admin_alert_log TO service_role;
ALTER TABLE public.admin_alert_log ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.claim_admin_alerts(_job_id uuid, _token uuid)
RETURNS boolean
LANGUAGE sql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
  WITH c AS (
    UPDATE public.admin_alert_dispatch SET claimed = true
    WHERE id = _job_id AND token = _token AND NOT claimed AND created_at > now() - interval '15 minutes'
    RETURNING 1
  ) SELECT EXISTS (SELECT 1 FROM c);
$$;

-- Claims event keys atomically so overlapping alert runs never email the same event twice.
CREATE OR REPLACE FUNCTION public.claim_admin_alert_events(_keys text[])
RETURNS SETOF text
LANGUAGE sql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
  INSERT INTO public.admin_alert_log (event_key)
  SELECT DISTINCT k FROM unnest(_keys) AS k WHERE k IS NOT NULL
  ON CONFLICT (event_key) DO NOTHING
  RETURNING event_key;
$$;

CREATE OR REPLACE FUNCTION public.queue_admin_alert()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'net'
AS $$
DECLARE
  endpoint_url text;
  prefs jsonb;
  alert_kind text := TG_ARGV[0];
  default_on boolean := coalesce(TG_ARGV[1], 'true')::boolean;
  job public.admin_alert_dispatch;
BEGIN
  BEGIN
    IF to_regclass('public.email_send_state') IS NULL THEN RETURN NULL; END IF;
    SELECT endpoint INTO endpoint_url FROM public.admin_alert_config WHERE id = true;
    IF endpoint_url IS NULL THEN RETURN NULL; END IF;
    SELECT value::jsonb INTO prefs FROM public.admin_settings WHERE key = 'email_alert_prefs';
    IF prefs IS NULL OR coalesce(trim(prefs->>'recipient'), '') = '' THEN RETURN NULL; END IF;
    IF NOT coalesce((prefs->>alert_kind)::boolean, default_on) THEN RETURN NULL; END IF;

    DELETE FROM public.admin_alert_dispatch WHERE created_at < now() - interval '1 day';
    INSERT INTO public.admin_alert_dispatch DEFAULT VALUES RETURNING * INTO job;
    PERFORM net.http_post(
      url := endpoint_url,
      headers := jsonb_build_object('Content-Type', 'application/json', 'x-alert-token', job.token::text),
      body := jsonb_build_object('job_id', job.id),
      timeout_milliseconds := 10000
    );
  EXCEPTION WHEN others THEN
    -- Never block the original save because of an alert problem.
    RAISE WARNING 'admin alert not queued: %', SQLERRM;
  END;
  RETURN NULL;
END;
$$;

REVOKE ALL ON FUNCTION public.claim_admin_alerts(uuid, uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.claim_admin_alert_events(text[]) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.queue_admin_alert() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.claim_admin_alerts(uuid, uuid) TO service_role;
GRANT EXECUTE ON FUNCTION public.claim_admin_alert_events(text[]) TO service_role;

CREATE TRIGGER admin_alert_new_application
AFTER INSERT ON public.curator_applications
FOR EACH ROW EXECUTE FUNCTION public.queue_admin_alert('new_application', 'true');

CREATE TRIGGER admin_alert_new_subscriber
AFTER INSERT ON public.email_subscribers
FOR EACH ROW EXECUTE FUNCTION public.queue_admin_alert('new_subscriber', 'false');

CREATE TRIGGER admin_alert_paid_order_insert
AFTER INSERT ON public.orders
FOR EACH ROW WHEN (NEW.payment_status = 'paid')
EXECUTE FUNCTION public.queue_admin_alert('new_order', 'true');

CREATE TRIGGER admin_alert_paid_order_update
AFTER UPDATE OF payment_status ON public.orders
FOR EACH ROW WHEN (NEW.payment_status = 'paid' AND OLD.payment_status IS DISTINCT FROM 'paid')
EXECUTE FUNCTION public.queue_admin_alert('new_order', 'true');

CREATE TRIGGER admin_alert_failed_email_insert
AFTER INSERT ON public.admin_email_messages
FOR EACH ROW WHEN (NEW.status = 'failed' AND NEW.audience <> 'alert')
EXECUTE FUNCTION public.queue_admin_alert('failed_email', 'true');

CREATE TRIGGER admin_alert_failed_email_update
AFTER UPDATE OF status ON public.admin_email_messages
FOR EACH ROW WHEN (NEW.status = 'failed' AND OLD.status IS DISTINCT FROM 'failed' AND NEW.audience <> 'alert')
EXECUTE FUNCTION public.queue_admin_alert('failed_email', 'true');