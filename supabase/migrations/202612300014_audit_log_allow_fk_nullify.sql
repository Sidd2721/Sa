-- Allow ON DELETE SET NULL referential cascade on audit_log(actor_id, target_user_id)
-- when an auth.users row is deleted (e.g. self-service delete-account), while keeping
-- audit_log strictly append-only against all direct UPDATE and DELETE statements.

create or replace function private.audit_log_immutable()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' then
    if new.id = old.id
       and new.action = old.action
       and new.detail = old.detail
       and new.created_at = old.created_at
       and (
         (new.actor_id is null and old.actor_id is not null and not exists (select 1 from auth.users u where u.id = old.actor_id))
         or new.actor_id is not distinct from old.actor_id
       )
       and (
         (new.target_user_id is null and old.target_user_id is not null and not exists (select 1 from auth.users u where u.id = old.target_user_id))
         or new.target_user_id is not distinct from old.target_user_id
       )
       and (new.actor_id is distinct from old.actor_id or new.target_user_id is distinct from old.target_user_id)
    then
      return new;
    end if;
  end if;

  raise exception 'audit_log_append_only';
end;
$$;

revoke all on function private.audit_log_immutable() from public, anon, authenticated;
