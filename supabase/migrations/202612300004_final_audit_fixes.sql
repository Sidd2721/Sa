-- Final audit fixes: never let the staff_members SELECT policy recurse into itself.
create or replace function private.is_staff_admin()
returns boolean
language sql
stable
security definer
set search_path = public, private, auth
as $$
  select private.is_staff_aal2()
    and exists (select 1 from public.staff_members s where s.user_id = auth.uid() and s.role = 'admin');
$$;

drop policy if exists staff_members_self_or_admin on public.staff_members;
create policy staff_members_self_or_admin on public.staff_members
for select to authenticated
using (user_id = auth.uid() or private.is_staff_admin());

grant execute on function private.is_staff_admin() to authenticated;
