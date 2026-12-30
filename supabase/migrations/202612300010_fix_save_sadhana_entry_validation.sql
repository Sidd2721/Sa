-- Forward migration: fix save_sadhana_entry payload check (remove undefined private.validate_entry_fields call)

create or replace function public.save_sadhana_entry(
  p_card_date date,
  p_entry jsonb,
  p_mark_complete boolean default false,
  p_client_version bigint default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, private, auth
as $$
declare
  v_today date := private.ist_today();
  v_profile public.profiles;
  v_center uuid;
  v_batch uuid;
  v_rules public.score_rules;
  v_rule_version text;
  v_score jsonb;
  v_card public.cards;
  v_complete boolean := coalesce(p_mark_complete, false);
  v_new_version bigint;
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
    if v_card.entry = p_entry and v_card.is_complete = v_complete and v_card.score = v_score then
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
        center_id = v_center,
        batch_id = v_batch,
        client_version = v_card.client_version + 1,
        last_saved_at = now()
    where id = v_card.id
    returning client_version into v_new_version;
  else
    v_new_version := 1;
    insert into public.cards(user_id, card_date, center_id, batch_id, entry, score, rule_version, is_complete, client_version, last_saved_at)
    values (auth.uid(), p_card_date, v_center, v_batch, p_entry, v_score, v_rule_version, v_complete, v_new_version, now())
    returning id into v_card.id;
  end if;

  update public.profiles
  set last_entry_date = greatest(coalesce(last_entry_date, p_card_date), p_card_date),
      last_seen_at = now(),
      updated_at = now()
  where user_id = auth.uid();

  perform private.refresh_center_stats_internal(date_trunc('week', p_card_date::timestamp)::date);

  return jsonb_build_object(
    'state', 'saved',
    'id', v_card.id,
    'version', v_new_version,
    'is_complete', v_complete,
    'score', v_score,
    'rule_version', v_rule_version
  );
end;
$$;
