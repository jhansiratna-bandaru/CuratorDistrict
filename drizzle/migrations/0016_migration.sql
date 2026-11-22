-- Shop social API keys are only used by backend functions; browsers never read them.
revoke all on public.store_social_configs from anon, authenticated;
grant all on public.store_social_configs to service_role;