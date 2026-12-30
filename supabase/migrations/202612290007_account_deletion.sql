-- Account deletion is callable only after the client has completed Auth re-authentication.
-- The RPC receives no user id: it always deletes the caller's account.
create or replace function public.delete_my_account()
returns void language plpgsql security definer set search_path = public, private, auth
as $$
declare v_user_id uuid := auth.uid();
begin
  if v_user_id is null then raise exception 'not_authenticated' using errcode = '28000'; end if;
  if coalesce((auth.jwt()->'amr')::jsonb @> '[{"method":"password"}]'::jsonb, false) = false
     and coalesce((auth.jwt()->>'reauthenticated')::boolean, false) = false then
    raise exception 'reauthentication_required' using errcode = '42501';
  end if;
  -- Personal rows cascade from auth.users. Audit rows use SET NULL and contain no names.
  delete from auth.users where id = v_user_id;
end;
$$;

revoke all on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;
grant execute on all functions in schema public to service_role;
