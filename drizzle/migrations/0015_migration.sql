-- Saved API keys and tokens become write-only for the browser:
-- admins can set, replace or clear them, and see whether one is saved
-- (with its last 4 characters), but the full value never leaves the backend.

create or replace function public.is_secret_setting(_key text)
returns boolean
language sql
immutable
set search_path = public
as $$
  select _key ~ '(_api_key|_api_token|_secret_key|_secret|_access_key|_access_token)$'
      or _key = 'cd_api_keys'
$$;

drop policy if exists "Admins can read settings" on public.admin_settings;
create policy "Admins can read settings" on public.admin_settings
  for select to authenticated
  using (public.has_role(auth.uid(), 'admin'::app_role) and not public.is_secret_setting(key));

drop policy if exists "Admins can insert settings" on public.admin_settings;
create policy "Admins can insert settings" on public.admin_settings
  for insert to authenticated
  with check (public.has_role(auth.uid(), 'admin'::app_role) and not public.is_secret_setting(key));

drop policy if exists "Admins can update settings" on public.admin_settings;
create policy "Admins can update settings" on public.admin_settings
  for update to authenticated
  using (public.has_role(auth.uid(), 'admin'::app_role) and not public.is_secret_setting(key))
  with check (public.has_role(auth.uid(), 'admin'::app_role) and not public.is_secret_setting(key));

drop policy if exists "Admins can delete settings" on public.admin_settings;
create policy "Admins can delete settings" on public.admin_settings
  for delete to authenticated
  using (public.has_role(auth.uid(), 'admin'::app_role) and not public.is_secret_setting(key));

-- Which of these secret settings are saved, plus a short hint.
create or replace function public.admin_secret_status(_keys text[])
returns table(key text, is_set boolean, hint text)
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if not public.has_role(auth.uid(), 'admin'::app_role) then
    raise exception 'Only admins can view saved keys' using errcode = '42501';
  end if;
  return query
    select k, (s.value is not null and length(s.value) > 0),
           case when s.value is null or length(s.value) = 0 then null
                when length(s.value) <= 8 then '••••'
                else '••••' || right(s.value, 4) end
    from unnest(_keys) as k
    left join public.admin_settings s on s.key = k
    where public.is_secret_setting(k) and k <> 'cd_api_keys';
end;
$$;

-- Save, replace, or (with an empty value) remove one secret setting.
create or replace function public.admin_set_secret(_key text, _value text)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.has_role(auth.uid(), 'admin'::app_role) then
    raise exception 'Only admins can change saved keys' using errcode = '42501';
  end if;
  if not public.is_secret_setting(_key) or _key = 'cd_api_keys' then
    raise exception 'Not a key setting: %', _key using errcode = '22023';
  end if;
  if _value is null or length(btrim(_value)) = 0 then
    delete from public.admin_settings where key = _key;
  else
    insert into public.admin_settings(key, value) values (_key, btrim(_value))
    on conflict (key) do update set value = excluded.value, updated_at = now();
  end if;
end;
$$;

-- CD API keys: list without the full key; full key returned only once on creation.
create or replace function public.admin_cd_api_keys()
returns table(id text, name text, owner_id uuid, enabled boolean, created_at text, hint text)
language plpgsql
stable
security definer
set search_path = public
as $$
declare raw text;
begin
  if not public.has_role(auth.uid(), 'admin'::app_role) then
    raise exception 'Only admins can view API keys' using errcode = '42501';
  end if;
  select value into raw from public.admin_settings where key = 'cd_api_keys';
  if raw is null or raw = '' then return; end if;
  return query
    select md5(e->>'key'), e->>'name', nullif(e->>'owner_id', '')::uuid,
           coalesce((e->>'enabled')::boolean, true), e->>'created_at',
           left(e->>'key', 6) || '••••' || right(e->>'key', 4)
    from jsonb_array_elements(raw::jsonb) e;
end;
$$;

create or replace function public.admin_cd_api_key_create(_name text, _owner_id uuid)
returns text
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  new_key text := 'cd_' || encode(extensions.gen_random_bytes(24), 'hex');
  list jsonb;
begin
  if not public.has_role(auth.uid(), 'admin'::app_role) then
    raise exception 'Only admins can create API keys' using errcode = '42501';
  end if;
  select coalesce(nullif(value, '')::jsonb, '[]'::jsonb) into list from public.admin_settings where key = 'cd_api_keys';
  list := coalesce(list, '[]'::jsonb) || jsonb_build_array(jsonb_build_object(
    'key', new_key,
    'name', coalesce(nullif(btrim(_name), ''), 'API key'),
    'owner_id', _owner_id,
    'enabled', true,
    'created_at', to_char(now() at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')));
  insert into public.admin_settings(key, value) values ('cd_api_keys', list::text)
  on conflict (key) do update set value = excluded.value, updated_at = now();
  return new_key;
end;
$$;

-- Turn a key on/off, or delete it (_delete = true).
create or replace function public.admin_cd_api_key_update(_id text, _enabled boolean, _delete boolean default false)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare list jsonb; out_list jsonb := '[]'::jsonb; e jsonb; found boolean := false;
begin
  if not public.has_role(auth.uid(), 'admin'::app_role) then
    raise exception 'Only admins can change API keys' using errcode = '42501';
  end if;
  select coalesce(nullif(value, '')::jsonb, '[]'::jsonb) into list from public.admin_settings where key = 'cd_api_keys';
  for e in select * from jsonb_array_elements(coalesce(list, '[]'::jsonb)) loop
    if md5(e->>'key') = _id then
      found := true;
      if not _delete then out_list := out_list || jsonb_build_array(jsonb_set(e, '{enabled}', to_jsonb(coalesce(_enabled, true)))); end if;
    else
      out_list := out_list || jsonb_build_array(e);
    end if;
  end loop;
  if not found then raise exception 'API key not found' using errcode = 'P0002'; end if;
  update public.admin_settings set value = out_list::text, updated_at = now() where key = 'cd_api_keys';
end;
$$;

revoke all on function public.admin_secret_status(text[]) from public, anon;
revoke all on function public.admin_set_secret(text, text) from public, anon;
revoke all on function public.admin_cd_api_keys() from public, anon;
revoke all on function public.admin_cd_api_key_create(text, uuid) from public, anon;
revoke all on function public.admin_cd_api_key_update(text, boolean, boolean) from public, anon;
grant execute on function public.admin_secret_status(text[]) to authenticated;
grant execute on function public.admin_set_secret(text, text) to authenticated;
grant execute on function public.admin_cd_api_keys() to authenticated;
grant execute on function public.admin_cd_api_key_create(text, uuid) to authenticated;
grant execute on function public.admin_cd_api_key_update(text, boolean, boolean) to authenticated;
grant execute on function public.is_secret_setting(text) to authenticated, anon, service_role;