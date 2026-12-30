-- Sadhana foundation. Score bands, targets and syllabus are data inputs and are
-- deliberately not seeded here while docs/inputs is absent.
create extension if not exists pgcrypto;
create schema if not exists private;

create type public.account_status as enum ('pending', 'active', 'suspended', 'expired', 'blocked');
create type public.staff_role as enum ('in_charge', 'admin');
create type public.consent_kind as enum ('privacy', 'terms', 'phone_sharing', 'reminders', 'guardian');

create table public.centers (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) between 2 and 120),
  created_at timestamptz not null default now()
);
create table public.batches (
  id uuid primary key default gen_random_uuid(),
  center_id uuid references public.centers(id) on delete restrict,
  name text not null check (length(trim(name)) between 2 and 120),
  exclude_from_averages boolean not null default false,
  created_at timestamptz not null default now()
);
create table public.profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  email text not null unique check (email = lower(trim(email))),
  full_name text not null check (length(trim(full_name)) between 2 and 80),
  birth_date date not null check (birth_date <= current_date),
  phone text,
  status public.account_status not null default 'pending',
  center_id uuid references public.centers(id) on delete restrict,
  batch_id uuid references public.batches(id) on delete restrict,
  joined_on date,
  access_until date,
  reminders_enabled boolean not null default false,
  last_seen_at timestamptz,
  last_entry_date date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check ((status = 'pending' and joined_on is null) or status <> 'pending')
);
create table public.staff_members (
  user_id uuid primary key references public.profiles(user_id) on delete cascade,
  role public.staff_role not null,
  center_id uuid references public.centers(id) on delete restrict,
  totp_enrolled_at timestamptz,
  created_at timestamptz not null default now()
);
create table public.invitations (
  id uuid primary key default gen_random_uuid(),
  email text not null unique check (email = lower(trim(email))),
  center_id uuid not null references public.centers(id) on delete restrict,
  batch_id uuid not null references public.batches(id) on delete restrict,
  role public.staff_role,
  invited_by uuid references auth.users(id) on delete set null,
  expires_at timestamptz not null,
  accepted_at timestamptz,
  created_at timestamptz not null default now()
);
create table public.legal_documents (
  kind public.consent_kind primary key,
  version text not null check (length(trim(version)) between 1 and 64),
  body text not null,
  published_at timestamptz not null default now()
);
create table public.consents (
  user_id uuid not null references public.profiles(user_id) on delete cascade,
  kind public.consent_kind not null,
  version text not null,
  guardian_name text,
  guardian_contact text,
  confirmed_by uuid references auth.users(id) on delete set null,
  confirmed_at timestamptz,
  created_at timestamptz not null default now(),
  primary key (user_id, kind, version),
  check (kind <> 'guardian' or (guardian_name is not null and guardian_contact is not null))
);
create table public.login_events (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles(user_id) on delete cascade,
  provider text not null check (length(provider) between 1 and 40),
  created_at timestamptz not null default now()
);
create index login_events_user_created_idx on public.login_events(user_id, created_at desc);
create table public.user_days (
  user_id uuid not null references public.profiles(user_id) on delete cascade,
  day date not null,
  opened_at timestamptz not null default now(),
  primary key (user_id, day)
);
create table public.score_rules (
  id uuid primary key default gen_random_uuid(),
  batch_id uuid not null references public.batches(id) on delete restrict,
  effective_from date not null,
  rules jsonb not null,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  unique (batch_id, effective_from)
);
create table public.cards (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(user_id) on delete cascade,
  card_date date not null,
  center_id uuid not null references public.centers(id) on delete restrict,
  batch_id uuid not null references public.batches(id) on delete restrict,
  entry jsonb not null default '{}'::jsonb,
  score jsonb,
  is_complete boolean not null default false,
  client_version bigint not null default 0,
  last_saved_at timestamptz not null default now(),
  unique (user_id, card_date)
);
create table public.entry_revisions (
  id bigint generated always as identity primary key,
  card_id uuid not null references public.cards(id) on delete cascade,
  user_id uuid not null references public.profiles(user_id) on delete cascade,
  client_version bigint not null,
  entry jsonb not null,
  score jsonb,
  created_at timestamptz not null default now()
);
create table public.center_stats (
  center_id uuid not null references public.centers(id) on delete cascade,
  week_start date not null,
  eligible_count integer not null default 0 check (eligible_count >= 0),
  average_percentage numeric(6, 2),
  filled_count integer not null default 0 check (filled_count >= 0),
  computed_at timestamptz not null default now(),
  primary key (center_id, week_start)
);
create table public.audit_log (
  id bigint generated always as identity primary key,
  actor_id uuid references auth.users(id) on delete set null,
  action text not null check (length(trim(action)) between 1 and 80),
  target_user_id uuid references auth.users(id) on delete set null,
  detail jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create table public.channels (
  id uuid primary key default gen_random_uuid(),
  center_id uuid references public.centers(id) on delete cascade,
  batch_id uuid references public.batches(id) on delete cascade,
  name text not null check (length(trim(name)) between 1 and 120),
  created_at timestamptz not null default now(),
  check (center_id is not null or batch_id is not null)
);
create table public.posts (
  id uuid primary key default gen_random_uuid(),
  channel_id uuid not null references public.channels(id) on delete cascade,
  title text not null check (length(trim(title)) between 1 and 200),
  body text not null check (length(body) <= 10000),
  media_key text,
  publish_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  created_by uuid references auth.users(id) on delete set null
);
create index posts_sync_idx on public.posts(channel_id, greatest(updated_at, publish_at));
create table public.post_ack (
  post_id uuid not null references public.posts(id) on delete cascade,
  user_id uuid not null references public.profiles(user_id) on delete cascade,
  acknowledged_at timestamptz not null default now(),
  primary key (post_id, user_id)
);
create table public.channel_read (
  channel_id uuid not null references public.channels(id) on delete cascade,
  user_id uuid not null references public.profiles(user_id) on delete cascade,
  last_seen_at timestamptz not null default now(),
  primary key (channel_id, user_id)
);
create table public.device_tokens (
  user_id uuid not null references public.profiles(user_id) on delete cascade,
  token_hash text not null,
  platform text not null check (platform in ('android', 'web')),
  token text not null,
  updated_at timestamptz not null default now(),
  primary key (user_id, token_hash)
);
create table public.push_runs (
  id bigint generated always as identity primary key,
  post_id uuid references public.posts(id) on delete cascade,
  run_date date not null,
  slot text not null check (slot in ('post', '07:00', '09:00', '22:30')),
  sent_count integer not null default 0,
  created_at timestamptz not null default now(),
  unique (post_id, run_date, slot)
);
create table public.syllabus_items (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('camp', 'vani')),
  title text not null,
  center_id uuid references public.centers(id) on delete cascade,
  created_at timestamptz not null default now()
);
create table public.syllabus_progress (
  item_id uuid not null references public.syllabus_items(id) on delete cascade,
  user_id uuid not null references public.profiles(user_id) on delete cascade,
  marked_by uuid not null references auth.users(id) on delete restrict,
  completed_at timestamptz not null default now(),
  primary key (item_id, user_id)
);

create or replace function private.current_user_active() returns boolean
language sql stable security definer set search_path = public, private
as $$ select exists (select 1 from public.profiles p where p.user_id = auth.uid() and p.status = 'active' and (p.access_until is null or p.access_until >= (now() at time zone 'Asia/Kolkata')::date)); $$;
create or replace function private.is_staff_aal2() returns boolean
language sql stable security definer set search_path = public, private
as $$ select exists (select 1 from public.staff_members s join public.profiles p on p.user_id = s.user_id where s.user_id = auth.uid() and s.totp_enrolled_at is not null and p.status = 'active' and (p.access_until is null or p.access_until >= (now() at time zone 'Asia/Kolkata')::date) and coalesce((auth.jwt()->>'aal'), 'aal1') = 'aal2'); $$;

alter table public.centers enable row level security;
alter table public.batches enable row level security;
alter table public.profiles enable row level security;
alter table public.staff_members enable row level security;
alter table public.invitations enable row level security;
alter table public.legal_documents enable row level security;
alter table public.consents enable row level security;
alter table public.login_events enable row level security;
alter table public.user_days enable row level security;
alter table public.score_rules enable row level security;
alter table public.cards enable row level security;
alter table public.entry_revisions enable row level security;
alter table public.center_stats enable row level security;
alter table public.audit_log enable row level security;
alter table public.channels enable row level security;
alter table public.posts enable row level security;
alter table public.post_ack enable row level security;
alter table public.channel_read enable row level security;
alter table public.device_tokens enable row level security;
alter table public.push_runs enable row level security;
alter table public.syllabus_items enable row level security;
alter table public.syllabus_progress enable row level security;

create policy profile_self_select on public.profiles for select to authenticated using (user_id = auth.uid());
create policy profile_staff_select on public.profiles for select to authenticated using (private.is_staff_aal2() and (exists (select 1 from public.staff_members s where s.user_id = auth.uid() and (s.role = 'admin' or s.center_id = profiles.center_id))));
create policy own_cards_select on public.cards for select to authenticated using (user_id = auth.uid());
create policy staff_cards_select on public.cards for select to authenticated using (private.is_staff_aal2() and exists (select 1 from public.staff_members s where s.user_id = auth.uid() and (s.role = 'admin' or s.center_id = cards.center_id)));
create policy active_centers_select on public.centers for select to authenticated using (private.current_user_active());
create policy active_batches_select on public.batches for select to authenticated using (private.current_user_active());
create policy legal_documents_select on public.legal_documents for select to anon, authenticated using (true);
create policy own_consents_select on public.consents for select to authenticated using (user_id = auth.uid());
create policy own_login_select on public.login_events for select to authenticated using (user_id = auth.uid());
create policy own_user_days_select on public.user_days for select to authenticated using (user_id = auth.uid());
create policy own_post_ack_select on public.post_ack for select to authenticated using (user_id = auth.uid());
create policy own_channel_read_select on public.channel_read for select to authenticated using (user_id = auth.uid());
create policy own_device_select on public.device_tokens for select to authenticated using (user_id = auth.uid());
create policy active_syllabus_select on public.syllabus_items for select to authenticated using (private.current_user_active());
create policy own_progress_select on public.syllabus_progress for select to authenticated using (user_id = auth.uid());
create policy staff_audit_select on public.audit_log for select to authenticated using (private.is_staff_aal2());

revoke all on all tables in schema public from anon, authenticated;
grant select on public.legal_documents to anon, authenticated;
grant select on public.centers, public.batches, public.profiles, public.cards, public.consents, public.login_events, public.user_days, public.post_ack, public.channel_read, public.device_tokens, public.syllabus_items, public.syllabus_progress, public.audit_log to authenticated;
grant usage, select on all sequences in schema public to authenticated;
revoke execute on all functions in schema public from public, anon;
grant execute on function private.current_user_active() to authenticated;
grant execute on function private.is_staff_aal2() to authenticated;

create or replace function public.touch_updated_at() returns trigger language plpgsql set search_path = public as $$ begin new.updated_at = now(); return new; end $$;
create trigger profiles_touch before update on public.profiles for each row execute function public.touch_updated_at();
create trigger posts_touch before update on public.posts for each row execute function public.touch_updated_at();

create or replace function public.confirm_guardian(p_user_id uuid, p_name text, p_contact text)
returns void language plpgsql security definer set search_path = public, private as $$
begin
  if not private.is_staff_aal2() then raise exception 'staff_aal2_required'; end if;
  if not exists (select 1 from public.staff_members s where s.user_id = auth.uid() and (s.role = 'admin' or s.center_id = (select center_id from public.profiles where user_id = p_user_id))) then raise exception 'cross_center_denied'; end if;
  insert into public.consents(user_id, kind, version, guardian_name, guardian_contact, confirmed_by, confirmed_at) values (p_user_id, 'guardian', 'confirmed', trim(p_name), trim(p_contact), auth.uid(), now());
  insert into public.audit_log(actor_id, action, target_user_id, detail) values (auth.uid(), 'confirm_guardian', p_user_id, jsonb_build_object('guardian_confirmed', true));
end; $$;
revoke execute on function public.confirm_guardian(uuid, text, text) from public, anon;
grant execute on function public.confirm_guardian(uuid, text, text) to authenticated;
