-- B5 reminder correctness: three UTC slots and a true idempotency key for cron runs.
alter table public.push_runs drop constraint if exists push_runs_slot_check;
alter table public.push_runs add constraint push_runs_slot_check check (slot in ('post', '13:30', '15:30', '17:00'));
create unique index if not exists push_runs_idempotency_uq
  on public.push_runs(coalesce(post_id, '00000000-0000-0000-0000-000000000000'::uuid), run_date, slot);
