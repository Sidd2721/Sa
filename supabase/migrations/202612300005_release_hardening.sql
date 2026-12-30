-- Phase 1B / 3 / 5 / 6 Release Hardening Migration.
-- Additive migration: never modifies earlier applied migrations 0001..202612300004.

-- ============================================================================
-- 1. Helper: rate-limiting table & atomic check (private schema only)
-- ============================================================================
create table if not exists private.rate_limits (
  user_id uuid not null,
  action text not null,
  window_start timestamptz not null,
  count integer not null default 1,
  primary key (user_id, action, window_start)
);

create or replace function private.enforce_rate_limit(
  p_action text,
  p_window_seconds integer,
  p_max_calls integer
)
returns void
language plpgsql
security definer
set search_path = public, private, auth
as $$
declare
  v_uid uuid := auth.uid();
  v_bucket timestamptz;
  v_count integer;
begin
  if v_uid is null then
    return;
  end if;
  v_bucket := to_timestamp(floor(extract(epoch from now()) / greatest(p_window_seconds, 1)) * greatest(p_window_seconds, 1));
  insert into private.rate_limits(user_id, action, window_start, count)
  values (v_uid, p_action, v_bucket, 1)
  on conflict (user_id, action, window_start) do update
    set count = private.rate_limits.count + 1
  returning count into v_count;

  if v_count > p_max_calls then
    raise exception 'rate_limit_exceeded' using errcode = 'P0429';
  end if;
end;
$$;

-- ============================================================================
-- 2. TOTP enrollment recognition & completion RPC (Phase 1)
-- ============================================================================
create or replace function private.is_staff_aal2()
returns boolean
language sql
stable
security definer
set search_path = public, private, auth
as $$
  select exists (
    select 1
    from public.staff_members s
    join public.profiles p on p.user_id = s.user_id
    where s.user_id = auth.uid()
      and p.status = 'active'
      and (p.access_until is null or p.access_until >= (now() at time zone 'Asia/Kolkata')::date)
      and coalesce((auth.jwt()->>'aal'), 'aal1') = 'aal2'
      and (
        s.totp_enrolled_at is not null
        or exists (
          select 1
          from auth.mfa_factors f
          where f.user_id = s.user_id
            and f.factor_type = 'totp'
            and f.status = 'verified'
        )
      )
  );
$$;

create or replace function public.complete_staff_totp_enrollment()
returns jsonb
language plpgsql
security definer
set search_path = public, private, auth
as $$
declare
  v_role public.staff_role;
  v_center uuid;
begin
  if auth.uid() is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  if coalesce((auth.jwt()->>'aal'), 'aal1') <> 'aal2' then
    raise exception 'staff_aal2_required' using errcode = '42501';
  end if;
  if not exists (
    select 1 from auth.mfa_factors f
    where f.user_id = auth.uid()
      and f.factor_type = 'totp'
      and f.status = 'verified'
  ) then
    raise exception 'totp_factor_not_verified' using errcode = '42501';
  end if;

  update public.staff_members
  set totp_enrolled_at = coalesce(totp_enrolled_at, now())
  where user_id = auth.uid()
  returning role, center_id into v_role, v_center;

  if v_role is null then
    raise exception 'staff_required' using errcode = '42501';
  end if;

  if not private.is_staff_aal2() then
    raise exception 'account_not_active' using errcode = '42501';
  end if;

  insert into public.audit_log(actor_id, action, target_user_id, detail)
  values (auth.uid(), 'totp_enrolled', auth.uid(), jsonb_build_object('role', v_role));

  return jsonb_build_object('role', v_role, 'center_id', v_center);
end;
$$;

-- ============================================================================
-- 3. app_config & runtime switches (Phase 1B / Min-version / TOP-UP G)
-- ============================================================================
create table if not exists public.app_config (
  key text primary key check (key in (
    'min_android_version',
    'min_android_code',
    'apk_download_url',
    'maintenance_message',
    'pause_reminders',
    'pause_announcements',
    'pause_signup'
  )),
  value jsonb not null,
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users(id) on delete set null
);

alter table public.app_config enable row level security;

drop policy if exists app_config_admin_read on public.app_config;
create policy app_config_admin_read on public.app_config
for select to authenticated
using (private.is_staff_admin());

revoke all on public.app_config from public, anon, authenticated;
grant select on public.app_config to authenticated;
grant all privileges on public.app_config to service_role;

insert into public.app_config(key, value) values
  ('min_android_version', '"1.0.0"'::jsonb),
  ('min_android_code', '1'::jsonb),
  ('apk_download_url', '""'::jsonb),
  ('maintenance_message', '""'::jsonb),
  ('pause_reminders', 'false'::jsonb),
  ('pause_announcements', 'false'::jsonb),
  ('pause_signup', 'false'::jsonb)
on conflict (key) do nothing;

create or replace function public.get_app_runtime_config()
returns jsonb
language sql
stable
security definer
set search_path = public, private, auth
as $$
  select jsonb_build_object(
    'min_android_version', coalesce((select value #>> '{}' from public.app_config where key = 'min_android_version'), '1.0.0'),
    'min_android_code', coalesce((select (value #>> '{}')::integer from public.app_config where key = 'min_android_code'), 1),
    'apk_download_url', coalesce((select value #>> '{}' from public.app_config where key = 'apk_download_url'), ''),
    'maintenance_message', coalesce((select value #>> '{}' from public.app_config where key = 'maintenance_message'), ''),
    'pause_reminders', coalesce((select (value #>> '{}')::boolean from public.app_config where key = 'pause_reminders'), false),
    'pause_announcements', coalesce((select (value #>> '{}')::boolean from public.app_config where key = 'pause_announcements'), false),
    'pause_signup', coalesce((select (value #>> '{}')::boolean from public.app_config where key = 'pause_signup'), false)
  );
$$;

create or replace function public.admin_set_app_config(
  p_min_android_version text default null,
  p_min_android_code integer default null,
  p_apk_download_url text default null,
  p_maintenance_message text default null,
  p_pause_reminders boolean default null,
  p_pause_announcements boolean default null,
  p_pause_signup boolean default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, private, auth
as $$
declare
  v_ver text;
  v_url text;
  v_msg text;
  v_changed text[] := '{}'::text[];
begin
  if not private.is_staff_admin() then
    raise exception 'admin_aal2_required' using errcode = '42501';
  end if;

  if p_min_android_version is not null then
    v_ver := trim(p_min_android_version);
    if length(v_ver) not between 1 and 32 or v_ver !~ '^\d+\.\d+\.\d+(-[0-9A-Za-z.-]+)?$' then
      raise exception 'invalid_min_android_version' using errcode = '22023';
    end if;
    insert into public.app_config(key, value, updated_at, updated_by)
    values ('min_android_version', to_jsonb(v_ver), now(), auth.uid())
    on conflict (key) do update set value = excluded.value, updated_at = now(), updated_by = auth.uid();
    v_changed := array_append(v_changed, 'min_android_version');
  end if;

  if p_min_android_code is not null then
    if p_min_android_code < 1 or p_min_android_code > 100000000 then
      raise exception 'invalid_min_android_code' using errcode = '22023';
    end if;
    insert into public.app_config(key, value, updated_at, updated_by)
    values ('min_android_code', to_jsonb(p_min_android_code), now(), auth.uid())
    on conflict (key) do update set value = excluded.value, updated_at = now(), updated_by = auth.uid();
    v_changed := array_append(v_changed, 'min_android_code');
  end if;

  if p_apk_download_url is not null then
    v_url := trim(p_apk_download_url);
    if v_url <> '' and (length(v_url) > 500 or v_url !~* '^https://[^\s<>"]+$') then
      raise exception 'invalid_apk_url' using errcode = '22023';
    end if;
    insert into public.app_config(key, value, updated_at, updated_by)
    values ('apk_download_url', to_jsonb(v_url), now(), auth.uid())
    on conflict (key) do update set value = excluded.value, updated_at = now(), updated_by = auth.uid();
    v_changed := array_append(v_changed, 'apk_download_url');
  end if;

  if p_maintenance_message is not null then
    v_msg := trim(p_maintenance_message);
    if length(v_msg) > 500 then
      raise exception 'invalid_maintenance_message' using errcode = '22023';
    end if;
    insert into public.app_config(key, value, updated_at, updated_by)
    values ('maintenance_message', to_jsonb(v_msg), now(), auth.uid())
    on conflict (key) do update set value = excluded.value, updated_at = now(), updated_by = auth.uid();
    v_changed := array_append(v_changed, 'maintenance_message');
  end if;

  if p_pause_reminders is not null then
    insert into public.app_config(key, value, updated_at, updated_by)
    values ('pause_reminders', to_jsonb(p_pause_reminders), now(), auth.uid())
    on conflict (key) do update set value = excluded.value, updated_at = now(), updated_by = auth.uid();
    v_changed := array_append(v_changed, 'pause_reminders');
  end if;

  if p_pause_announcements is not null then
    insert into public.app_config(key, value, updated_at, updated_by)
    values ('pause_announcements', to_jsonb(p_pause_announcements), now(), auth.uid())
    on conflict (key) do update set value = excluded.value, updated_at = now(), updated_by = auth.uid();
    v_changed := array_append(v_changed, 'pause_announcements');
  end if;

  if p_pause_signup is not null then
    insert into public.app_config(key, value, updated_at, updated_by)
    values ('pause_signup', to_jsonb(p_pause_signup), now(), auth.uid())
    on conflict (key) do update set value = excluded.value, updated_at = now(), updated_by = auth.uid();
    v_changed := array_append(v_changed, 'pause_signup');
  end if;

  insert into public.audit_log(actor_id, action, detail)
  values (auth.uid(), 'admin_set_app_config', jsonb_build_object('keys', to_jsonb(v_changed)));

  return public.get_app_runtime_config();
end;
$$;

-- ============================================================================
-- 4. F-10 Separate Reminders & Announcements Consent
-- ============================================================================
alter table public.profiles add column if not exists announcements_enabled boolean not null default false;
alter type public.consent_kind add value if not exists 'announcements';

alter table public.consents drop constraint if exists consents_kind_check;
alter table public.consents add constraint consents_kind_check
  check (kind::text in ('privacy', 'terms', 'phone_sharing', 'reminders', 'announcements', 'guardian'));

create or replace function public.record_consent(p_kind public.consent_kind, p_version text, p_granted boolean)
returns void
language plpgsql
security definer
set search_path = public, private, auth
as $$
declare
  v_kind_text text := p_kind::text;
  v_granted boolean := coalesce(p_granted, false);
begin
  if auth.uid() is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  perform private.enforce_rate_limit('record_consent', 60, 20);
  if v_kind_text = 'guardian' then
    raise exception 'guardian_staff_only' using errcode = '42501';
  end if;
  if length(trim(coalesce(p_version, ''))) not between 1 and 64 then
    raise exception 'invalid_consent_version' using errcode = '22023';
  end if;

  insert into public.consents(user_id, kind, version, granted)
  values (auth.uid(), p_kind, trim(p_version), v_granted)
  on conflict (user_id, kind, version) do update
    set granted = excluded.granted,
        created_at = now();

  if v_kind_text = 'reminders' then
    update public.profiles
    set reminders_enabled = v_granted,
        updated_at = now()
    where user_id = auth.uid();
  elsif v_kind_text = 'announcements' then
    update public.profiles
    set announcements_enabled = v_granted,
        updated_at = now()
    where user_id = auth.uid();
  end if;
end;
$$;

create or replace function public.update_my_notification_prefs(
  p_reminders_enabled boolean default null,
  p_announcements_enabled boolean default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, private, auth
as $$
declare
  v_profile public.profiles;
begin
  if auth.uid() is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  perform private.enforce_rate_limit('update_my_notification_prefs', 60, 20);
  if not private.current_user_active() then
    raise exception 'account_not_active' using errcode = '42501';
  end if;

  update public.profiles
  set reminders_enabled = coalesce(p_reminders_enabled, reminders_enabled),
      announcements_enabled = coalesce(p_announcements_enabled, announcements_enabled),
      updated_at = now()
  where user_id = auth.uid()
  returning * into v_profile;

  if p_reminders_enabled is not null then
    insert into public.consents(user_id, kind, version, granted)
    values (auth.uid(), 'reminders'::text::public.consent_kind, 'v1', p_reminders_enabled)
    on conflict (user_id, kind, version) do update
      set granted = excluded.granted,
          created_at = now();
  end if;

  if p_announcements_enabled is not null then
    insert into public.consents(user_id, kind, version, granted)
    values (auth.uid(), 'announcements'::text::public.consent_kind, 'v1', p_announcements_enabled)
    on conflict (user_id, kind, version) do update
      set granted = excluded.granted,
          created_at = now();
  end if;

  return jsonb_build_object(
    'reminders_enabled', v_profile.reminders_enabled,
    'announcements_enabled', v_profile.announcements_enabled
  );
end;
$$;

-- ============================================================================
-- 5. F-06 get_post_by_id & https://-only announcements
-- ============================================================================
alter table public.posts add column if not exists link_url text;
alter table public.posts drop constraint if exists posts_link_url_https_check;
alter table public.posts add constraint posts_link_url_https_check
  check (link_url is null or (length(link_url) <= 2048 and link_url ~* '^https://[^\s<>"]+$'));

create or replace function public.clear_deleted_post()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if new.deleted_at is not null and old.deleted_at is null then
    new.title := '[deleted]';
    new.body := '';
    new.media_key := null;
    new.link_url := null;
  end if;
  return new;
end;
$$;

drop function if exists public.create_announcement(text, text, uuid, uuid, timestamptz);
create or replace function public.create_announcement(
  p_title text,
  p_body text,
  p_center_id uuid default null,
  p_batch_id uuid default null,
  p_publish_at timestamptz default now(),
  p_link_url text default null
)
returns uuid
language plpgsql
security definer
set search_path = public, private, auth
as $$
declare
  v_role public.staff_role;
  v_actor_center uuid;
  v_channel_id uuid;
  v_post_id uuid;
  v_title text := trim(coalesce(p_title, ''));
  v_body text := coalesce(p_body, '');
  v_link text := nullif(trim(coalesce(p_link_url, '')), '');
begin
  if not private.is_staff_aal2() then
    raise exception 'staff_aal2_required' using errcode = '42501';
  end if;
  if length(v_title) not between 1 and 200 or length(v_body) > 10000 then
    raise exception 'invalid_announcement' using errcode = '22023';
  end if;
  if v_link is not null and (length(v_link) > 2048 or v_link !~* '^https://[^\s<>"]+$') then
    raise exception 'non_https_link_forbidden' using errcode = '22023';
  end if;
  if v_body ~* '(http://|javascript:|data:|vbscript:|file:|<script|<iframe|<img|<svg|<object|<embed|<a\s)'
     or v_title ~* '(http://|javascript:|data:|vbscript:|file:|<script|<iframe|<img|<svg|<object|<embed|<a\s)' then
    raise exception 'non_https_link_forbidden' using errcode = '22023';
  end if;
  if lower(concat(v_title, ' ', v_body)) ~ '(score|percentage|marks|full[_ ]?name|email|phone|birth[_ ]?date)' then
    raise exception 'personal_push_content_forbidden' using errcode = '22023';
  end if;

  select s.role, s.center_id into v_role, v_actor_center
  from public.staff_members s
  where s.user_id = auth.uid();
  if v_role is null then
    raise exception 'staff_required' using errcode = '42501';
  end if;

  if v_role = 'in_charge' and (
    p_center_id is null
    or p_center_id is distinct from v_actor_center
    or p_batch_id is not null
  ) then
    raise exception 'center_scope_denied' using errcode = '42501';
  end if;

  if p_batch_id is not null and not exists (
    select 1 from public.batches b
    where b.id = p_batch_id and (p_center_id is null or b.center_id = p_center_id)
  ) then
    raise exception 'batch_center_mismatch' using errcode = '22023';
  end if;

  if p_center_id is not null and not exists (
    select 1 from public.centers c where c.id = p_center_id
  ) then
    raise exception 'center_not_found' using errcode = 'P0002';
  end if;

  select c.id into v_channel_id
  from public.channels c
  where c.center_id is not distinct from p_center_id
    and c.batch_id is not distinct from p_batch_id
    and c.name = case when p_center_id is null and p_batch_id is null then 'Organization announcements' else 'Announcements' end
  order by c.created_at
  limit 1;

  if v_channel_id is null then
    insert into public.channels(center_id, batch_id, name)
    values (
      p_center_id,
      p_batch_id,
      case when p_center_id is null and p_batch_id is null then 'Organization announcements' else 'Announcements' end
    )
    returning id into v_channel_id;
  end if;

  insert into public.posts(channel_id, title, body, link_url, media_key, publish_at, created_by)
  values (v_channel_id, v_title, v_body, v_link, null, coalesce(p_publish_at, now()), auth.uid())
  returning id into v_post_id;

  insert into public.audit_log(actor_id, action, detail)
  values (
    auth.uid(),
    'create_announcement',
    jsonb_build_object('post_id', v_post_id, 'center_id', p_center_id, 'batch_id', p_batch_id, 'publish_at', coalesce(p_publish_at, now()))
  );

  return v_post_id;
end;
$$;

create or replace function public.get_post_by_id(p_post_id uuid)
returns table (
  id uuid,
  channel_id uuid,
  title text,
  body text,
  link_url text,
  publish_at timestamptz,
  updated_at timestamptz,
  acked boolean
)
language sql
stable
security definer
set search_path = public, private, auth
as $$
  select
    p.id,
    p.channel_id,
    p.title,
    p.body,
    p.link_url,
    p.publish_at,
    p.updated_at,
    (pa.post_id is not null) as acked
  from public.posts p
  left join public.post_ack pa
    on pa.post_id = p.id
   and pa.user_id = auth.uid()
  where auth.uid() is not null
    and p.id = p_post_id
    and p.deleted_at is null
    and p.publish_at <= now()
    and private.can_read_channel(p.channel_id);
$$;

-- ============================================================================
-- 6. F-08 Login history RPCs (rate-limited, 12-month window)
-- ============================================================================
create or replace function public.record_login_event(p_provider text default null)
returns void
language plpgsql
security definer
set search_path = public, private, auth
as $$
declare
  v_provider text;
begin
  if auth.uid() is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  perform private.enforce_rate_limit('record_login_event', 60, 15);

  v_provider := lower(trim(coalesce(
    nullif(p_provider, ''),
    auth.jwt()->'app_metadata'->>'provider',
    'email'
  )));
  v_provider := left(regexp_replace(v_provider, '[^a-z0-9_-]', '', 'g'), 40);
  if length(v_provider) = 0 then
    v_provider := 'email';
  end if;

  if exists (select 1 from public.profiles where user_id = auth.uid()) then
    insert into public.login_events(user_id, provider)
    values (auth.uid(), v_provider);
  end if;
end;
$$;

create or replace function public.get_my_login_history(p_limit integer default 50)
returns table (
  id bigint,
  provider text,
  created_at timestamptz
)
language sql
stable
security definer
set search_path = public, private, auth
as $$
  select le.id, le.provider, le.created_at
  from public.login_events le
  where auth.uid() is not null
    and le.user_id = auth.uid()
    and le.created_at >= now() - interval '12 months'
  order by le.created_at desc, le.id desc
  limit least(greatest(coalesce(p_limit, 50), 1), 100);
$$;

-- ============================================================================
-- 7. TOP-UP E: cards.rule_version, score_rules non-overlap & shared scoring
-- ============================================================================
alter table public.cards add column if not exists rule_version text;
alter table public.score_rules add column if not exists effective_to date;
alter table public.score_rules drop constraint if exists score_rules_effective_range_check;
alter table public.score_rules add constraint score_rules_effective_range_check
  check (effective_to is null or effective_to >= effective_from);

do $$
begin
  if exists (select 1 from pg_available_extensions where name = 'btree_gist') then
    execute 'create extension if not exists btree_gist with schema extensions';
    if not exists (
      select 1 from pg_constraint
      where conname = 'score_rules_no_overlap'
        and conrelid = 'public.score_rules'::regclass
    ) then
      alter table public.score_rules
        add constraint score_rules_no_overlap
        exclude using gist (
          batch_id with =,
          daterange(effective_from, coalesce(effective_to, 'infinity'::date), '[]') with &&
        );
    end if;
  end if;
end;
$$;

create or replace function private.prevent_score_rule_overlap()
returns trigger
language plpgsql
set search_path = public, private
as $$
begin
  if exists (
    select 1
    from public.score_rules r
    where r.batch_id = new.batch_id
      and r.id is distinct from new.id
      and daterange(r.effective_from, coalesce(r.effective_to, 'infinity'::date), '[]')
          && daterange(new.effective_from, coalesce(new.effective_to, 'infinity'::date), '[]')
  ) then
    raise exception 'score_rule_date_overlap' using errcode = '23P01';
  end if;
  return new;
end;
$$;

drop trigger if exists score_rules_no_overlap_trg on public.score_rules;
create trigger score_rules_no_overlap_trg
before insert or update on public.score_rules
for each row execute function private.prevent_score_rule_overlap();

create or replace function private.compute_card_score(p_rules jsonb, p_entry jsonb)
returns jsonb
language plpgsql
immutable
set search_path = public, private
as $$
declare
  v_test_only boolean := coalesce((p_rules->>'test_only')::boolean, true);
  v_field jsonb;
  v_band jsonb;
  v_key text;
  v_dim text;
  v_val numeric;
  v_marks numeric;
  v_field_max numeric;
  v_earned numeric := 0;
  v_max numeric := 0;
  v_dims jsonb := '{}'::jsonb;
  v_complete boolean := true;
begin
  if v_test_only or p_rules is null or jsonb_typeof(p_rules->'fields') <> 'array' then
    return jsonb_build_object(
      'blocked', true,
      'reason', 'official_score_chart_missing',
      'test_only', v_test_only
    );
  end if;

  for v_field in select value from jsonb_array_elements(p_rules->'fields')
  loop
    v_key := v_field->>'key';
    v_dim := coalesce(nullif(v_field->>'dimension', ''), 'soul');
    select coalesce(max(greatest((b->>'marks')::numeric, 0)), 0)
      into v_field_max
    from jsonb_array_elements(coalesce(v_field->'bands', '[]'::jsonb)) as b;

    v_max := v_max + v_field_max;

    if p_entry is null or not (p_entry ? v_key) or jsonb_typeof(p_entry->v_key) <> 'number' then
      v_complete := false;
      continue;
    end if;

    v_val := (p_entry->>v_key)::numeric;
    v_marks := 0;
    for v_band in select value from jsonb_array_elements(coalesce(v_field->'bands', '[]'::jsonb))
    loop
      if v_val >= (v_band->>'min')::numeric and v_val <= (v_band->>'max')::numeric then
        v_marks := least(greatest((v_band->>'marks')::numeric, 0), v_field_max);
        exit;
      end if;
    end loop;

    v_earned := v_earned + v_marks;
    v_dims := jsonb_set(
      v_dims,
      array[v_dim],
      to_jsonb(coalesce((v_dims->>v_dim)::numeric, 0) + v_marks),
      true
    );
  end loop;

  return jsonb_build_object(
    'blocked', false,
    'test_only', false,
    'dimensions', v_dims,
    'earned', v_earned,
    'maximum', v_max,
    'percentage', case when v_max = 0 then null else round((v_earned / v_max) * 100, 2) end,
    'complete', v_complete
  );
end;
$$;

create or replace function public.save_sadhana_entry(
  p_card_date date,
  p_entry jsonb,
  p_mark_complete boolean,
  p_client_version bigint default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, private, auth
as $$
declare
  v_profile public.profiles;
  v_center uuid;
  v_batch uuid;
  v_rules public.score_rules;
  v_card public.cards;
  v_today date := private.ist_today();
  v_complete boolean := coalesce(p_mark_complete, false);
  v_score jsonb;
  v_rule_version text;
begin
  if auth.uid() is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  perform private.enforce_rate_limit('save_sadhana_entry', 60, 60);

  if p_entry is null
     or jsonb_typeof(p_entry) <> 'object'
     or (select count(*) from jsonb_object_keys(p_entry)) > 40
     or octet_length(p_entry::text) > 16384 then
    raise exception 'invalid_payload' using errcode = '22023';
  end if;

  select * into v_profile from public.profiles where user_id = auth.uid();
  if not found
     or v_profile.status <> 'active'
     or (v_profile.access_until is not null and v_profile.access_until < v_today) then
    raise exception 'account_not_active' using errcode = '42501';
  end if;

  if p_card_date is null or p_card_date > v_today or p_card_date < v_today - 2 then
    if p_card_date is null
       or p_card_date > v_today
       or not exists (
         select 1 from public.unlocked_dates
         where user_id = auth.uid() and card_date = p_card_date
       ) then
      raise exception 'date_locked' using errcode = '42501';
    end if;
  end if;

  select a.center_id, a.batch_id into v_center, v_batch
  from public.devotee_assignments a
  where a.user_id = auth.uid()
    and a.from_date <= p_card_date
    and (a.to_date is null or a.to_date >= p_card_date)
  order by a.from_date desc
  limit 1;

  if v_center is null then
    v_center := v_profile.center_id;
    v_batch := v_profile.batch_id;
  end if;
  if v_center is null or v_batch is null then
    raise exception 'no_assignment' using errcode = '42501';
  end if;

  select * into v_rules
  from public.score_rules r
  where r.batch_id = v_batch
    and r.effective_from <= p_card_date
    and (r.effective_to is null or r.effective_to >= p_card_date)
  order by r.effective_from desc
  limit 1;
  if not found then
    raise exception 'score_rule_missing';
  end if;

  if v_complete and not private.required_fields_present(v_rules.rules, p_entry) then
    raise exception 'required_fields_missing' using errcode = '22023';
  end if;

  v_rule_version := v_rules.effective_from::text;
  v_score := private.compute_card_score(v_rules.rules, p_entry);

  select * into v_card
  from public.cards
  where user_id = auth.uid() and card_date = p_card_date
  for update;

  if found then
    if v_card.entry = p_entry and v_card.is_complete = v_complete then
      return jsonb_build_object(
        'state', 'saved',
        'id', v_card.id,
        'version', v_card.client_version,
        'is_complete', v_card.is_complete,
        'score', v_card.score,
        'rule_version', v_card.rule_version
      );
    end if;
    if p_client_version is null or p_client_version <> v_card.client_version then
      return jsonb_build_object(
        'state', 'conflict',
        'status', 'conflict',
        'id', v_card.id,
        'server_version', v_card.client_version,
        'server_entry', v_card.entry,
        'server_is_complete', v_card.is_complete,
        'server_score', v_card.score
      );
    end if;
    insert into public.entry_revisions(card_id, user_id, client_version, entry, score)
    values (v_card.id, auth.uid(), v_card.client_version, v_card.entry, v_card.score);
    update public.cards
    set entry = p_entry,
        score = v_score,
        rule_version = v_rule_version,
        is_complete = v_complete,
        client_version = v_card.client_version + 1,
        center_id = v_center,
        batch_id = v_batch,
        last_saved_at = now()
    where id = v_card.id
    returning * into v_card;
  else
    insert into public.cards(user_id, card_date, center_id, batch_id, entry, score, rule_version, is_complete, client_version)
    values (auth.uid(), p_card_date, v_center, v_batch, p_entry, v_score, v_rule_version, v_complete, 1)
    returning * into v_card;
  end if;

  update public.profiles
  set last_seen_at = now(),
      last_entry_date = greatest(coalesce(last_entry_date, p_card_date), p_card_date)
  where user_id = auth.uid();

  return jsonb_build_object(
    'state', 'saved',
    'id', v_card.id,
    'version', v_card.client_version,
    'is_complete', v_card.is_complete,
    'score', v_card.score,
    'rule_version', v_card.rule_version
  );
end;
$$;

-- ============================================================================
-- 8. F-09 Live Admin RPCs & Re-score engine (reversible & audited)
-- ============================================================================
create table if not exists public.rescore_runs (
  id uuid primary key default gen_random_uuid(),
  batch_id uuid not null references public.batches(id) on delete restrict,
  from_date date not null,
  to_date date not null,
  status text not null default 'applied' check (status in ('applied', 'rolled_back')),
  affected_count integer not null default 0 check (affected_count >= 0),
  previous_cards jsonb not null default '[]'::jsonb,
  applied_by uuid references auth.users(id) on delete set null,
  applied_at timestamptz not null default now(),
  rolled_back_by uuid references auth.users(id) on delete set null,
  rolled_back_at timestamptz,
  check (to_date >= from_date)
);

alter table public.rescore_runs enable row level security;
drop policy if exists rescore_runs_admin_read on public.rescore_runs;
create policy rescore_runs_admin_read on public.rescore_runs
for select to authenticated
using (private.is_staff_admin());

revoke all on public.rescore_runs from public, anon, authenticated;
grant select on public.rescore_runs to authenticated;
grant all privileges on public.rescore_runs to service_role;

create or replace function public.get_staff_devotees(
  p_search text default null,
  p_status text default null,
  p_center_id uuid default null,
  p_batch_id uuid default null,
  p_limit integer default 50,
  p_offset integer default 0
)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, private, auth
as $$
declare
  v_role public.staff_role;
  v_actor_center uuid;
  v_center_filter uuid;
  v_limit integer := least(greatest(coalesce(p_limit, 50), 1), 200);
  v_offset integer := greatest(coalesce(p_offset, 0), 0);
  v_search text := nullif(lower(trim(coalesce(p_search, ''))), '');
  v_today date := private.ist_today();
  v_total integer := 0;
  v_rows jsonb := '[]'::jsonb;
begin
  if not private.is_staff_aal2() then
    raise exception 'staff_aal2_required' using errcode = '42501';
  end if;
  select s.role, s.center_id into v_role, v_actor_center
  from public.staff_members s where s.user_id = auth.uid();
  if v_role is null then
    raise exception 'staff_required' using errcode = '42501';
  end if;
  if v_role = 'in_charge' and p_center_id is not null and p_center_id is distinct from v_actor_center then
    raise exception 'cross_center_denied' using errcode = '42501';
  end if;
  v_center_filter := case when v_role = 'in_charge' then v_actor_center else p_center_id end;

  select count(*)::integer into v_total
  from public.profiles p
  where (v_center_filter is null or p.center_id = v_center_filter)
    and (p_batch_id is null or p.batch_id = p_batch_id)
    and (p_status is null or p.status::text = p_status)
    and (
      v_search is null
      or lower(p.full_name) like '%' || v_search || '%'
      or lower(p.email) like '%' || v_search || '%'
      or lower(left(replace(p.user_id::text, '-', ''), 8)) like v_search || '%'
    );

  select coalesce(jsonb_agg(row_obj), '[]'::jsonb) into v_rows
  from (
    select jsonb_build_object(
      'user_id', p.user_id,
      'email', p.email,
      'full_name', p.full_name,
      'status', p.status,
      'birth_date', p.birth_date,
      'is_under_18', private.is_minor_ist(p.birth_date),
      'guardian_confirmed', exists (
        select 1 from public.consents c
        where c.user_id = p.user_id and c.kind::text = 'guardian' and c.confirmed_at is not null
      ),
      'center_id', p.center_id,
      'center_name', ctr.name,
      'batch_id', p.batch_id,
      'batch_name', b.name,
      'excluded_from_averages', coalesce(b.exclude_from_averages, false),
      'joined_on', p.joined_on,
      'access_until', p.access_until,
      'last_seen_at', p.last_seen_at,
      'last_entry_date', p.last_entry_date,
      'reminders_enabled', p.reminders_enabled,
      'announcements_enabled', p.announcements_enabled,
      'staff_role', sm.role,
      'support_code', upper(left(replace(p.user_id::text, '-', ''), 8))
    ) as row_obj
    from public.profiles p
    left join public.centers ctr on ctr.id = p.center_id
    left join public.batches b on b.id = p.batch_id
    left join public.staff_members sm on sm.user_id = p.user_id
    where (v_center_filter is null or p.center_id = v_center_filter)
      and (p_batch_id is null or p.batch_id = p_batch_id)
      and (p_status is null or p.status::text = p_status)
      and (
        v_search is null
        or lower(p.full_name) like '%' || v_search || '%'
        or lower(p.email) like '%' || v_search || '%'
        or lower(left(replace(p.user_id::text, '-', ''), 8)) like v_search || '%'
      )
    order by p.full_name asc, p.user_id asc
    limit v_limit offset v_offset
  ) sub;

  return jsonb_build_object(
    'total', v_total,
    'limit', v_limit,
    'offset', v_offset,
    'today', v_today,
    'rows', v_rows
  );
end;
$$;

create or replace function public.get_staff_devotee_detail(p_user_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public, private, auth
as $$
declare
  v_profile public.profiles;
  v_center_name text;
  v_batch_name text;
  v_staff_role public.staff_role;
  v_guardian_confirmed boolean;
  v_assignments jsonb;
  v_consents jsonb;
  v_cards jsonb;
  v_unlocked jsonb;
  v_logins jsonb;
begin
  if not private.is_staff_aal2() or not private.can_access_user(p_user_id) then
    raise exception 'staff_scope_denied' using errcode = '42501';
  end if;

  select * into v_profile from public.profiles where user_id = p_user_id;
  if not found then
    raise exception 'target_not_found' using errcode = 'P0002';
  end if;

  if p_user_id <> auth.uid() then
    perform public.log_profile_view(p_user_id);
  end if;

  select name into v_center_name from public.centers where id = v_profile.center_id;
  select name into v_batch_name from public.batches where id = v_profile.batch_id;
  select role into v_staff_role from public.staff_members where user_id = p_user_id;
  select exists (
    select 1 from public.consents c
    where c.user_id = p_user_id and c.kind::text = 'guardian' and c.confirmed_at is not null
  ) into v_guardian_confirmed;

  select coalesce(jsonb_agg(jsonb_build_object(
    'id', a.id,
    'from_date', a.from_date,
    'to_date', a.to_date,
    'center_id', a.center_id,
    'center_name', c.name,
    'batch_id', a.batch_id,
    'batch_name', b.name
  ) order by a.from_date desc), '[]'::jsonb)
  into v_assignments
  from public.devotee_assignments a
  left join public.centers c on c.id = a.center_id
  left join public.batches b on b.id = a.batch_id
  where a.user_id = p_user_id;

  select coalesce(jsonb_agg(jsonb_build_object(
    'kind', c.kind,
    'version', c.version,
    'granted', c.granted,
    'guardian_name', c.guardian_name,
    'guardian_contact', c.guardian_contact,
    'confirmed_at', c.confirmed_at,
    'created_at', c.created_at
  ) order by c.created_at desc), '[]'::jsonb)
  into v_consents
  from public.consents c
  where c.user_id = p_user_id;

  select coalesce(jsonb_agg(card_row), '[]'::jsonb)
  into v_cards
  from (
    select jsonb_build_object(
      'id', cd.id,
      'card_date', cd.card_date,
      'center_id', cd.center_id,
      'batch_id', cd.batch_id,
      'entry', cd.entry,
      'score', cd.score,
      'rule_version', cd.rule_version,
      'is_complete', cd.is_complete,
      'client_version', cd.client_version,
      'last_saved_at', cd.last_saved_at
    ) as card_row
    from public.cards cd
    where cd.user_id = p_user_id
    order by cd.card_date desc
    limit 30
  ) sub;

  select coalesce(jsonb_agg(jsonb_build_object(
    'card_date', u.card_date,
    'reason', u.reason,
    'created_at', u.created_at
  ) order by u.card_date desc), '[]'::jsonb)
  into v_unlocked
  from public.unlocked_dates u
  where u.user_id = p_user_id;

  select coalesce(jsonb_agg(login_row), '[]'::jsonb)
  into v_logins
  from (
    select jsonb_build_object('id', le.id, 'provider', le.provider, 'created_at', le.created_at) as login_row
    from public.login_events le
    where le.user_id = p_user_id
      and le.created_at >= now() - interval '12 months'
    order by le.created_at desc
    limit 20
  ) sub;

  return jsonb_build_object(
    'profile', jsonb_build_object(
      'user_id', v_profile.user_id,
      'email', v_profile.email,
      'full_name', v_profile.full_name,
      'birth_date', v_profile.birth_date,
      'phone', v_profile.phone,
      'status', v_profile.status,
      'is_under_18', private.is_minor_ist(v_profile.birth_date),
      'guardian_confirmed', v_guardian_confirmed,
      'center_id', v_profile.center_id,
      'center_name', v_center_name,
      'batch_id', v_profile.batch_id,
      'batch_name', v_batch_name,
      'joined_on', v_profile.joined_on,
      'access_until', v_profile.access_until,
      'reminders_enabled', v_profile.reminders_enabled,
      'announcements_enabled', v_profile.announcements_enabled,
      'last_seen_at', v_profile.last_seen_at,
      'last_entry_date', v_profile.last_entry_date,
      'staff_role', v_staff_role,
      'support_code', upper(left(replace(v_profile.user_id::text, '-', ''), 8))
    ),
    'assignments', v_assignments,
    'consents', v_consents,
    'recent_cards', v_cards,
    'unlocked_dates', v_unlocked,
    'login_events', v_logins
  );
end;
$$;

create or replace function public.get_staff_audit_log(
  p_limit integer default 50,
  p_offset integer default 0
)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, private, auth
as $$
declare
  v_role public.staff_role;
  v_actor_center uuid;
  v_limit integer := least(greatest(coalesce(p_limit, 50), 1), 200);
  v_offset integer := greatest(coalesce(p_offset, 0), 0);
  v_total integer := 0;
  v_rows jsonb := '[]'::jsonb;
begin
  if not private.is_staff_aal2() then
    raise exception 'staff_aal2_required' using errcode = '42501';
  end if;
  select s.role, s.center_id into v_role, v_actor_center
  from public.staff_members s where s.user_id = auth.uid();
  if v_role is null then
    raise exception 'staff_required' using errcode = '42501';
  end if;

  with scoped as (
    select
      al.id,
      al.action,
      al.actor_id,
      ap.email as actor_email,
      al.target_user_id,
      tp.email as target_email,
      al.detail,
      al.created_at
    from public.audit_log al
    left join public.profiles ap on ap.user_id = al.actor_id
    left join public.profiles tp on tp.user_id = al.target_user_id
    where v_role = 'admin'
       or (
         v_role = 'in_charge'
         and v_actor_center is not null
         and (
           (al.target_user_id is not null and tp.center_id = v_actor_center)
           or (al.target_user_id is null and (al.detail->>'center_id') = v_actor_center::text)
           or al.actor_id = auth.uid()
         )
       )
  )
  select
    (select count(*)::integer from scoped),
    coalesce((
      select jsonb_agg(row_obj)
      from (
        select jsonb_build_object(
          'id', id,
          'action', action,
          'actor_id', actor_id,
          'actor_email', actor_email,
          'target_user_id', target_user_id,
          'target_email', target_email,
          'detail', detail,
          'created_at', created_at
        ) as row_obj
        from scoped
        order by created_at desc, id desc
        limit v_limit offset v_offset
      ) page
    ), '[]'::jsonb)
  into v_total, v_rows;

  return jsonb_build_object('total', v_total, 'limit', v_limit, 'offset', v_offset, 'rows', v_rows);
end;
$$;

create or replace function public.get_staff_inactive_devotees(
  p_center_id uuid default null,
  p_limit integer default 50,
  p_offset integer default 0
)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, private, auth
as $$
declare
  v_role public.staff_role;
  v_actor_center uuid;
  v_center_filter uuid;
  v_today date := private.ist_today();
  v_threshold date := private.ist_today() - 7;
  v_limit integer := least(greatest(coalesce(p_limit, 50), 1), 200);
  v_offset integer := greatest(coalesce(p_offset, 0), 0);
  v_total integer := 0;
  v_rows jsonb := '[]'::jsonb;
begin
  if not private.is_staff_aal2() then
    raise exception 'staff_aal2_required' using errcode = '42501';
  end if;
  select s.role, s.center_id into v_role, v_actor_center
  from public.staff_members s where s.user_id = auth.uid();
  if v_role is null then
    raise exception 'staff_required' using errcode = '42501';
  end if;
  if v_role = 'in_charge' and p_center_id is not null and p_center_id is distinct from v_actor_center then
    raise exception 'cross_center_denied' using errcode = '42501';
  end if;
  v_center_filter := case when v_role = 'in_charge' then v_actor_center else p_center_id end;

  with inactive as (
    select
      p.user_id,
      p.full_name,
      p.email,
      p.center_id,
      c.name as center_name,
      p.batch_id,
      b.name as batch_name,
      p.joined_on,
      p.last_entry_date,
      p.last_seen_at,
      upper(left(replace(p.user_id::text, '-', ''), 8)) as support_code
    from public.profiles p
    left join public.centers c on c.id = p.center_id
    left join public.batches b on b.id = p.batch_id
    where p.status = 'active'
      and (p.access_until is null or p.access_until >= v_today)
      and p.center_id is not null
      and (v_center_filter is null or p.center_id = v_center_filter)
      and coalesce(p.last_entry_date, (p.joined_on + 7)) < v_threshold
      and not exists (select 1 from public.staff_members sm where sm.user_id = p.user_id)
  )
  select
    (select count(*)::integer from inactive),
    coalesce((
      select jsonb_agg(row_obj)
      from (
        select to_jsonb(inactive.*) as row_obj
        from inactive
        order by last_entry_date asc nulls first, joined_on asc, full_name asc
        limit v_limit offset v_offset
      ) page
    ), '[]'::jsonb)
  into v_total, v_rows;

  return jsonb_build_object(
    'total', v_total,
    'limit', v_limit,
    'offset', v_offset,
    'threshold_date', v_threshold,
    'rows', v_rows
  );
end;
$$;

create or replace function public.get_staff_announcements(
  p_limit integer default 50,
  p_offset integer default 0
)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, private, auth
as $$
declare
  v_role public.staff_role;
  v_actor_center uuid;
  v_limit integer := least(greatest(coalesce(p_limit, 50), 1), 200);
  v_offset integer := greatest(coalesce(p_offset, 0), 0);
  v_total integer := 0;
  v_rows jsonb := '[]'::jsonb;
begin
  if not private.is_staff_aal2() then
    raise exception 'staff_aal2_required' using errcode = '42501';
  end if;
  select s.role, s.center_id into v_role, v_actor_center
  from public.staff_members s where s.user_id = auth.uid();
  if v_role is null then
    raise exception 'staff_required' using errcode = '42501';
  end if;

  with visible as (
    select
      p.id,
      p.channel_id,
      c.center_id,
      ctr.name as center_name,
      c.batch_id,
      b.name as batch_name,
      p.title,
      p.body,
      p.link_url,
      p.publish_at,
      p.updated_at,
      p.deleted_at,
      coalesce((select sum(pr.sent_count) from public.push_runs pr where pr.post_id = p.id), 0)::integer as sent_count,
      coalesce((select sum(pr.failed_count) from public.push_runs pr where pr.post_id = p.id), 0)::integer as failed_count,
      (select count(distinct nd.user_id) from public.notification_deliveries nd where nd.post_id = p.id and nd.state = 'sent')::integer as reached_count,
      (select count(distinct cr.user_id) from public.channel_read cr where cr.channel_id = p.channel_id and cr.last_seen_at >= p.publish_at)::integer as seen_count,
      (select count(distinct pa.user_id) from public.post_ack pa where pa.post_id = p.id)::integer as acked_count
    from public.posts p
    join public.channels c on c.id = p.channel_id
    left join public.centers ctr on ctr.id = c.center_id
    left join public.batches b on b.id = c.batch_id
    where v_role = 'admin'
       or (v_role = 'in_charge' and ((c.center_id is null and c.batch_id is null) or c.center_id = v_actor_center))
  )
  select
    (select count(*)::integer from visible),
    coalesce((
      select jsonb_agg(to_jsonb(page.*))
      from (
        select * from visible
        order by publish_at desc, id desc
        limit v_limit offset v_offset
      ) page
    ), '[]'::jsonb)
  into v_total, v_rows;

  return jsonb_build_object('total', v_total, 'limit', v_limit, 'offset', v_offset, 'rows', v_rows);
end;
$$;

create or replace function public.staff_delete_announcement(p_post_id uuid)
returns void
language plpgsql
security definer
set search_path = public, private, auth
as $$
declare
  v_role public.staff_role;
  v_actor_center uuid;
  v_channel public.channels;
  v_post public.posts;
begin
  if not private.is_staff_aal2() then
    raise exception 'staff_aal2_required' using errcode = '42501';
  end if;
  select s.role, s.center_id into v_role, v_actor_center
  from public.staff_members s where s.user_id = auth.uid();
  if v_role is null then
    raise exception 'staff_required' using errcode = '42501';
  end if;

  select * into v_post from public.posts where id = p_post_id;
  if not found then
    raise exception 'post_not_found' using errcode = 'P0002';
  end if;
  select * into v_channel from public.channels where id = v_post.channel_id;
  if v_role = 'in_charge' and (v_channel.center_id is distinct from v_actor_center or v_channel.batch_id is not null) then
    raise exception 'center_scope_denied' using errcode = '42501';
  end if;

  update public.posts
  set deleted_at = coalesce(deleted_at, now()),
      updated_at = now()
  where id = p_post_id;

  insert into public.audit_log(actor_id, action, detail)
  values (auth.uid(), 'delete_announcement', jsonb_build_object('post_id', p_post_id, 'center_id', v_channel.center_id));
end;
$$;

create or replace function public.staff_reactivate(p_user_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public, private, auth
as $$
declare
  v_role public.staff_role;
  v_actor_center uuid;
  v_target public.profiles;
  v_today date := private.ist_today();
begin
  if not private.is_staff_aal2() then
    raise exception 'staff_aal2_required' using errcode = '42501';
  end if;
  select s.role, s.center_id into v_role, v_actor_center
  from public.staff_members s where s.user_id = auth.uid();
  if v_role is null then
    raise exception 'staff_required' using errcode = '42501';
  end if;

  select * into v_target from public.profiles where user_id = p_user_id;
  if not found then
    raise exception 'target_not_found' using errcode = 'P0002';
  end if;
  if v_role = 'in_charge' and v_target.center_id is distinct from v_actor_center then
    raise exception 'cross_center_denied' using errcode = '42501';
  end if;
  if v_target.center_id is null or v_target.batch_id is null then
    raise exception 'no_assignment' using errcode = '22023';
  end if;
  if v_target.birth_date is not null and private.is_minor_ist(v_target.birth_date)
     and not exists (
       select 1 from public.consents c
       where c.user_id = p_user_id and c.kind::text = 'guardian' and c.confirmed_at is not null
     ) then
    raise exception 'guardian_confirmation_required' using errcode = '42501';
  end if;

  update public.profiles
  set status = 'active',
      joined_on = coalesce(joined_on, v_today),
      access_until = case when access_until is not null and access_until < v_today then null else access_until end,
      updated_at = now()
  where user_id = p_user_id;

  insert into public.devotee_assignments(user_id, from_date, center_id, batch_id)
  select p_user_id, coalesce(v_target.joined_on, v_today), v_target.center_id, v_target.batch_id
  where not exists (select 1 from public.devotee_assignments a where a.user_id = p_user_id);

  insert into public.audit_log(actor_id, action, target_user_id, detail)
  values (auth.uid(), 'reactivate', p_user_id, jsonb_build_object('center_id', v_target.center_id, 'batch_id', v_target.batch_id));

  return jsonb_build_object('ok', true, 'action', 'reactivate', 'user_id', p_user_id);
end;
$$;

create or replace function public.admin_create_center_or_batch(
  p_kind text,
  p_name text,
  p_center_id uuid default null,
  p_exclude_from_averages boolean default false
)
returns jsonb
language plpgsql
security definer
set search_path = public, private, auth
as $$
declare
  v_name text := trim(coalesce(p_name, ''));
  v_center_id uuid := p_center_id;
  v_batch_id uuid;
  v_id uuid;
begin
  if not private.is_staff_admin() then
    raise exception 'admin_aal2_required' using errcode = '42501';
  end if;
  if p_kind not in ('center', 'batch') then
    raise exception 'invalid_kind' using errcode = '22023';
  end if;
  if length(v_name) not between 2 and 120 then
    raise exception 'invalid_name' using errcode = '22023';
  end if;

  if p_kind = 'center' then
    insert into public.centers(name) values (v_name) returning id into v_center_id;
    insert into public.channels(center_id, batch_id, name) values (v_center_id, null, 'Announcements');
    v_id := v_center_id;
    insert into public.audit_log(actor_id, action, detail)
    values (auth.uid(), 'create_center', jsonb_build_object('center_id', v_center_id, 'name', v_name));
  else
    if v_center_id is null or not exists (select 1 from public.centers c where c.id = v_center_id) then
      raise exception 'center_not_found' using errcode = 'P0002';
    end if;
    insert into public.batches(center_id, name, exclude_from_averages)
    values (v_center_id, v_name, coalesce(p_exclude_from_averages, false))
    returning id into v_batch_id;
    insert into public.channels(center_id, batch_id, name) values (v_center_id, v_batch_id, 'Announcements');
    v_id := v_batch_id;
    insert into public.audit_log(actor_id, action, detail)
    values (auth.uid(), 'create_batch', jsonb_build_object('center_id', v_center_id, 'batch_id', v_batch_id, 'name', v_name));
  end if;

  return jsonb_build_object(
    'ok', true,
    'kind', p_kind,
    'id', v_id,
    'center_id', v_center_id,
    'batch_id', v_batch_id,
    'name', v_name
  );
end;
$$;

create or replace function public.preview_rescore(
  p_batch_id uuid,
  p_from_date date,
  p_to_date date default null
)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, private, auth
as $$
declare
  v_to_date date := coalesce(p_to_date, private.ist_today());
  v_total integer := 0;
  v_changed integer := 0;
  v_sample jsonb := '[]'::jsonb;
begin
  if not private.is_staff_admin() then
    raise exception 'admin_aal2_required' using errcode = '42501';
  end if;
  if p_batch_id is null or not exists (select 1 from public.batches b where b.id = p_batch_id) then
    raise exception 'batch_not_found' using errcode = 'P0002';
  end if;
  if p_from_date is null or v_to_date < p_from_date then
    raise exception 'invalid_date_range' using errcode = '22023';
  end if;

  with candidates as (
    select
      c.id as card_id,
      c.card_date,
      c.rule_version as old_rule_version,
      c.score as old_score,
      r.effective_from::text as new_rule_version,
      private.compute_card_score(r.rules, c.entry) as new_score
    from public.cards c
    left join lateral (
      select a.batch_id
      from public.devotee_assignments a
      where a.user_id = c.user_id
        and a.from_date <= c.card_date
        and (a.to_date is null or a.to_date >= c.card_date)
      order by a.from_date desc
      limit 1
    ) assign on true
    join lateral (
      select sr.effective_from, sr.rules
      from public.score_rules sr
      where sr.batch_id = coalesce(assign.batch_id, c.batch_id)
        and sr.effective_from <= c.card_date
        and (sr.effective_to is null or sr.effective_to >= c.card_date)
      order by sr.effective_from desc
      limit 1
    ) r on true
    where c.card_date between p_from_date and v_to_date
      and coalesce(assign.batch_id, c.batch_id) = p_batch_id
  )
  select
    count(*)::integer,
    count(*) filter (where old_score is distinct from new_score or old_rule_version is distinct from new_rule_version)::integer,
    coalesce((
      select jsonb_agg(to_jsonb(s.*))
      from (
        select card_id, card_date, old_rule_version, new_rule_version, old_score, new_score
        from candidates
        where old_score is distinct from new_score or old_rule_version is distinct from new_rule_version
        order by card_date desc, card_id
        limit 50
      ) s
    ), '[]'::jsonb)
  into v_total, v_changed, v_sample
  from candidates;

  return jsonb_build_object(
    'batch_id', p_batch_id,
    'from_date', p_from_date,
    'to_date', v_to_date,
    'total_cards', v_total,
    'changed_count', v_changed,
    'sample', v_sample
  );
end;
$$;

create or replace function public.apply_rescore(
  p_batch_id uuid,
  p_from_date date,
  p_to_date date default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, private, auth
as $$
declare
  v_to_date date := coalesce(p_to_date, private.ist_today());
  v_snapshot jsonb := '[]'::jsonb;
  v_affected integer := 0;
  v_run_id uuid;
  v_week date;
begin
  if not private.is_staff_admin() then
    raise exception 'admin_aal2_required' using errcode = '42501';
  end if;
  if p_batch_id is null or not exists (select 1 from public.batches b where b.id = p_batch_id) then
    raise exception 'batch_not_found' using errcode = 'P0002';
  end if;
  if p_from_date is null or v_to_date < p_from_date then
    raise exception 'invalid_date_range' using errcode = '22023';
  end if;

  with candidates as (
    select
      c.id as card_id,
      c.score as previous_score,
      c.rule_version as previous_rule_version,
      r.effective_from::text as new_rule_version,
      private.compute_card_score(r.rules, c.entry) as new_score
    from public.cards c
    left join lateral (
      select a.batch_id
      from public.devotee_assignments a
      where a.user_id = c.user_id
        and a.from_date <= c.card_date
        and (a.to_date is null or a.to_date >= c.card_date)
      order by a.from_date desc
      limit 1
    ) assign on true
    join lateral (
      select sr.effective_from, sr.rules
      from public.score_rules sr
      where sr.batch_id = coalesce(assign.batch_id, c.batch_id)
        and sr.effective_from <= c.card_date
        and (sr.effective_to is null or sr.effective_to >= c.card_date)
      order by sr.effective_from desc
      limit 1
    ) r on true
    where c.card_date between p_from_date and v_to_date
      and coalesce(assign.batch_id, c.batch_id) = p_batch_id
      and (c.score is distinct from private.compute_card_score(r.rules, c.entry) or c.rule_version is distinct from r.effective_from::text)
  ),
  updated as (
    update public.cards c
    set score = cand.new_score,
        rule_version = cand.new_rule_version
    from candidates cand
    where c.id = cand.card_id
    returning cand.card_id, cand.previous_score, cand.previous_rule_version
  )
  select
    count(*)::integer,
    coalesce(jsonb_agg(jsonb_build_object(
      'card_id', card_id,
      'previous_score', previous_score,
      'previous_rule_version', previous_rule_version
    )), '[]'::jsonb)
  into v_affected, v_snapshot
  from updated;

  insert into public.rescore_runs(batch_id, from_date, to_date, status, affected_count, previous_cards, applied_by)
  values (p_batch_id, p_from_date, v_to_date, 'applied', v_affected, v_snapshot, auth.uid())
  returning id into v_run_id;

  insert into public.audit_log(actor_id, action, detail)
  values (auth.uid(), 'apply_rescore', jsonb_build_object('run_id', v_run_id, 'batch_id', p_batch_id, 'from_date', p_from_date, 'to_date', v_to_date, 'affected_count', v_affected));

  for v_week in
    select distinct date_trunc('week', d::timestamp)::date
    from generate_series(p_from_date, v_to_date, interval '1 day') d
  loop
    perform public.refresh_center_stats(v_week);
  end loop;

  return jsonb_build_object(
    'run_id', v_run_id,
    'batch_id', p_batch_id,
    'from_date', p_from_date,
    'to_date', v_to_date,
    'affected_count', v_affected,
    'status', 'applied'
  );
end;
$$;

create or replace function public.rollback_rescore(p_run_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public, private, auth
as $$
declare
  v_run public.rescore_runs;
  v_restored integer := 0;
  v_week date;
begin
  if not private.is_staff_admin() then
    raise exception 'admin_aal2_required' using errcode = '42501';
  end if;

  select * into v_run from public.rescore_runs where id = p_run_id for update;
  if not found then
    raise exception 'rescore_run_not_found' using errcode = 'P0002';
  end if;
  if v_run.status <> 'applied' then
    raise exception 'rescore_already_rolled_back' using errcode = '22023';
  end if;

  with prev as (
    select
      (elem->>'card_id')::uuid as card_id,
      elem->'previous_score' as previous_score,
      elem->>'previous_rule_version' as previous_rule_version
    from jsonb_array_elements(v_run.previous_cards) as elem
  ),
  restored as (
    update public.cards c
    set score = prev.previous_score,
        rule_version = prev.previous_rule_version
    from prev
    where c.id = prev.card_id
    returning c.id
  )
  select count(*)::integer into v_restored from restored;

  update public.rescore_runs
  set status = 'rolled_back',
      rolled_back_by = auth.uid(),
      rolled_back_at = now()
  where id = p_run_id;

  insert into public.audit_log(actor_id, action, detail)
  values (auth.uid(), 'rollback_rescore', jsonb_build_object('run_id', p_run_id, 'restored_count', v_restored));

  for v_week in
    select distinct date_trunc('week', d::timestamp)::date
    from generate_series(v_run.from_date, v_run.to_date, interval '1 day') d
  loop
    perform public.refresh_center_stats(v_week);
  end loop;

  return jsonb_build_object(
    'run_id', p_run_id,
    'restored_count', v_restored,
    'status', 'rolled_back'
  );
end;
$$;

-- ============================================================================
-- 9. Phase 6 DB Constraints & Cron Hardening (pg_net 5000ms + center_stats)
-- ============================================================================
alter table public.profiles drop constraint if exists profiles_phone_length_check;
alter table public.profiles add constraint profiles_phone_length_check
  check (phone is null or length(trim(phone)) between 6 and 32);

alter table public.cards drop constraint if exists cards_entry_size_check;
alter table public.cards add constraint cards_entry_size_check
  check (jsonb_typeof(entry) = 'object' and octet_length(entry::text) <= 16384);

alter table public.cards drop constraint if exists cards_client_version_check;
alter table public.cards add constraint cards_client_version_check
  check (client_version >= 0);

alter table public.device_tokens drop constraint if exists device_tokens_token_length_check;
alter table public.device_tokens add constraint device_tokens_token_length_check
  check (length(token) between 10 and 4096 and length(token_hash) between 16 and 128);

do $$
declare
  v_job record;
begin
  if to_regclass('cron.job') is not null and to_regclass('vault.decrypted_secrets') is not null then
    for v_job in
      select jobname
      from cron.job
      where jobname in (
        'sadhana-send-push-every-minute',
        'sadhana-reminders-1930-ist',
        'sadhana-reminders-2100-ist',
        'sadhana-reminders-2230-ist',
        'sadhana-refresh-center-stats-hourly',
        'sadhana-prune-old-data-daily'
      )
    loop
      perform cron.unschedule(v_job.jobname);
    end loop;

    perform cron.schedule(
      'sadhana-send-push-every-minute',
      '* * * * *',
      $job$
        select net.http_post(
          url := (select decrypted_secret from vault.decrypted_secrets where name = 'sadhana_functions_base_url') || '/functions/v1/send-push',
          headers := jsonb_build_object('Content-Type', 'application/json', 'x-cron-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'sadhana_cron_shared_secret')),
          body := '{}'::jsonb,
          timeout_milliseconds := 5000
        )
      $job$
    );
    perform cron.schedule('sadhana-reminders-1930-ist', '30 13 * * *', $job$select net.http_post(
      url := (select decrypted_secret from vault.decrypted_secrets where name = 'sadhana_functions_base_url') || '/functions/v1/send-reminders',
      headers := jsonb_build_object('Content-Type', 'application/json', 'x-cron-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'sadhana_cron_shared_secret')),
      body := '{"slot":"13:30"}'::jsonb,
      timeout_milliseconds := 5000
    )$job$);
    perform cron.schedule('sadhana-reminders-2100-ist', '30 15 * * *', $job$select net.http_post(
      url := (select decrypted_secret from vault.decrypted_secrets where name = 'sadhana_functions_base_url') || '/functions/v1/send-reminders',
      headers := jsonb_build_object('Content-Type', 'application/json', 'x-cron-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'sadhana_cron_shared_secret')),
      body := '{"slot":"15:30"}'::jsonb,
      timeout_milliseconds := 5000
    )$job$);
    perform cron.schedule('sadhana-reminders-2230-ist', '0 17 * * *', $job$select net.http_post(
      url := (select decrypted_secret from vault.decrypted_secrets where name = 'sadhana_functions_base_url') || '/functions/v1/send-reminders',
      headers := jsonb_build_object('Content-Type', 'application/json', 'x-cron-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'sadhana_cron_shared_secret')),
      body := '{"slot":"17:00"}'::jsonb,
      timeout_milliseconds := 5000
    )$job$);
    perform cron.schedule(
      'sadhana-refresh-center-stats-hourly',
      '15 * * * *',
      $job$
        select public.refresh_center_stats(date_trunc('week', ((now() at time zone 'Asia/Kolkata')::date)::timestamp)::date)
      $job$
    );
    perform cron.schedule(
      'sadhana-prune-old-data-daily',
      '30 20 * * *',
      $job$
        delete from private.rate_limits where window_start < now() - interval '1 day';
        delete from public.login_events where created_at < now() - interval '12 months';
      $job$
    );
  end if;
exception when others then
  null;
end;
$$;

-- ============================================================================
-- 10. Explicit function privilege hardening
-- ============================================================================
revoke all on function
  private.enforce_rate_limit(text, integer, integer),
  private.is_staff_aal2(),
  private.prevent_score_rule_overlap(),
  private.compute_card_score(jsonb, jsonb),
  public.clear_deleted_post(),
  public.complete_staff_totp_enrollment(),
  public.get_app_runtime_config(),
  public.admin_set_app_config(text, integer, text, text, boolean, boolean, boolean),
  public.record_consent(public.consent_kind, text, boolean),
  public.update_my_notification_prefs(boolean, boolean),
  public.create_announcement(text, text, uuid, uuid, timestamptz, text),
  public.get_post_by_id(uuid),
  public.record_login_event(text),
  public.get_my_login_history(integer),
  public.save_sadhana_entry(date, jsonb, boolean, bigint),
  public.get_staff_devotees(text, text, uuid, uuid, integer, integer),
  public.get_staff_devotee_detail(uuid),
  public.get_staff_audit_log(integer, integer),
  public.get_staff_inactive_devotees(uuid, integer, integer),
  public.get_staff_announcements(integer, integer),
  public.staff_delete_announcement(uuid),
  public.staff_reactivate(uuid),
  public.admin_create_center_or_batch(text, text, uuid, boolean),
  public.preview_rescore(uuid, date, date),
  public.apply_rescore(uuid, date, date),
  public.rollback_rescore(uuid)
from public, anon, authenticated;

grant execute on function public.get_app_runtime_config() to anon, authenticated, service_role;

grant execute on function
  private.is_staff_aal2(),
  public.complete_staff_totp_enrollment(),
  public.admin_set_app_config(text, integer, text, text, boolean, boolean, boolean),
  public.record_consent(public.consent_kind, text, boolean),
  public.update_my_notification_prefs(boolean, boolean),
  public.create_announcement(text, text, uuid, uuid, timestamptz, text),
  public.get_post_by_id(uuid),
  public.record_login_event(text),
  public.get_my_login_history(integer),
  public.save_sadhana_entry(date, jsonb, boolean, bigint),
  public.get_staff_devotees(text, text, uuid, uuid, integer, integer),
  public.get_staff_devotee_detail(uuid),
  public.get_staff_audit_log(integer, integer),
  public.get_staff_inactive_devotees(uuid, integer, integer),
  public.get_staff_announcements(integer, integer),
  public.staff_delete_announcement(uuid),
  public.staff_reactivate(uuid),
  public.admin_create_center_or_batch(text, text, uuid, boolean),
  public.preview_rescore(uuid, date, date),
  public.apply_rescore(uuid, date, date),
  public.rollback_rescore(uuid)
to authenticated, service_role;
