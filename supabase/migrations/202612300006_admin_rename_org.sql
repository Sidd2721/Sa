-- UAT admin org rename RPCs: allow active aal2 admins to rename centers and batches
-- with strict empty search_path, validation, and audit logging.

create or replace function public.admin_rename_center(
  p_center_id uuid,
  p_name text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_name text := pg_catalog.btrim(pg_catalog.coalesce(p_name, ''));
  v_old_name text;
  v_role public.staff_role;
begin
  if not private.is_staff_aal2() then
    raise exception 'staff_aal2_required' using errcode = '42501';
  end if;

  select s.role into v_role
  from public.staff_members s
  where s.user_id = auth.uid();

  if v_role is distinct from 'admin'::public.staff_role then
    raise exception 'admin_aal2_required' using errcode = '42501';
  end if;

  if pg_catalog.length(v_name) < 2 or pg_catalog.length(v_name) > 80 then
    raise exception 'invalid_name' using errcode = '22023';
  end if;

  select c.name into v_old_name
  from public.centers c
  where c.id = p_center_id
  for update;

  if not found then
    raise exception 'center_not_found' using errcode = 'P0002';
  end if;

  update public.centers
  set name = v_name
  where id = p_center_id;

  insert into public.audit_log(actor_id, action, detail)
  values (
    auth.uid(),
    'admin_rename_center',
    pg_catalog.jsonb_build_object(
      'center_id', p_center_id,
      'old_name', v_old_name,
      'new_name', v_name
    )
  );

  return pg_catalog.jsonb_build_object(
    'ok', true,
    'id', p_center_id,
    'center_id', p_center_id,
    'name', v_name
  );
end;
$$;

create or replace function public.admin_rename_batch(
  p_batch_id uuid,
  p_name text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_name text := pg_catalog.btrim(pg_catalog.coalesce(p_name, ''));
  v_old_name text;
  v_center_id uuid;
  v_role public.staff_role;
begin
  if not private.is_staff_aal2() then
    raise exception 'staff_aal2_required' using errcode = '42501';
  end if;

  select s.role into v_role
  from public.staff_members s
  where s.user_id = auth.uid();

  if v_role is distinct from 'admin'::public.staff_role then
    raise exception 'admin_aal2_required' using errcode = '42501';
  end if;

  if pg_catalog.length(v_name) < 2 or pg_catalog.length(v_name) > 80 then
    raise exception 'invalid_name' using errcode = '22023';
  end if;

  select b.name, b.center_id into v_old_name, v_center_id
  from public.batches b
  where b.id = p_batch_id
  for update;

  if not found then
    raise exception 'batch_not_found' using errcode = 'P0002';
  end if;

  update public.batches
  set name = v_name
  where id = p_batch_id;

  insert into public.audit_log(actor_id, action, detail)
  values (
    auth.uid(),
    'admin_rename_batch',
    pg_catalog.jsonb_build_object(
      'batch_id', p_batch_id,
      'center_id', v_center_id,
      'old_name', v_old_name,
      'new_name', v_name
    )
  );

  return pg_catalog.jsonb_build_object(
    'ok', true,
    'id', p_batch_id,
    'batch_id', p_batch_id,
    'center_id', v_center_id,
    'name', v_name
  );
end;
$$;

revoke all on function
  public.admin_rename_center(uuid, text),
  public.admin_rename_batch(uuid, text)
from public, anon, authenticated;

grant execute on function
  public.admin_rename_center(uuid, text),
  public.admin_rename_batch(uuid, text)
to authenticated, service_role;
