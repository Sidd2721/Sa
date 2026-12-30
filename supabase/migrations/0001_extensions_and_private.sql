create extension if not exists pgcrypto with schema extensions;

create schema if not exists private;
revoke all on schema private from public;
grant usage on schema private to service_role;

create or replace function private.jwt_aal()
returns text
language sql
stable
security definer
set search_path = pg_catalog
as $$
  select coalesce((nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'aal'), 'aal1');
$$;

revoke all on function private.jwt_aal() from public, anon, authenticated;
grant execute on function private.jwt_aal() to authenticated, service_role;
