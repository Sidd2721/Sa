-- PostgreSQL-compatible replacement for the Round 2 save-entry payload-size check.
-- jsonb_object_length is not available on the supported local PostgreSQL image.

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
begin
  if auth.uid() is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  if p_entry is null
     or jsonb_typeof(p_entry) <> 'object'
     or (select count(*) from jsonb_object_keys(p_entry)) > 40
     or octet_length(p_entry::text) > 16384 then
    raise exception 'invalid_payload' using errcode = '22023';
  end if;

  select * into v_profile from public.profiles where user_id = auth.uid();
  if not found or v_profile.status <> 'active'
     or (v_profile.access_until is not null and v_profile.access_until < v_today) then
    raise exception 'account_not_active' using errcode = '42501';
  end if;

  if p_card_date is null or p_card_date > v_today or p_card_date < v_today - 2 then
    if p_card_date is null or p_card_date > v_today or not exists (
      select 1 from public.unlocked_dates where user_id = auth.uid() and card_date = p_card_date
    ) then
      raise exception 'date_locked' using errcode = '42501';
    end if;
  end if;

  select a.center_id, a.batch_id into v_center, v_batch
  from public.devotee_assignments a
  where a.user_id = auth.uid() and a.from_date <= p_card_date
    and (a.to_date is null or a.to_date >= p_card_date)
  order by a.from_date desc limit 1;
  if v_center is null then
    v_center := v_profile.center_id;
    v_batch := v_profile.batch_id;
  end if;
  if v_center is null or v_batch is null then raise exception 'no_assignment' using errcode = '42501'; end if;

  select * into v_rules from public.score_rules r
  where r.batch_id = v_batch and r.effective_from <= p_card_date
  order by r.effective_from desc limit 1;
  if not found then raise exception 'score_rule_missing'; end if;
  if v_complete and not private.required_fields_present(v_rules.rules, p_entry) then
    raise exception 'required_fields_missing' using errcode = '22023';
  end if;

  v_score := jsonb_build_object('blocked', true, 'reason', 'official_score_chart_missing',
    'test_only', coalesce((v_rules.rules->>'test_only')::boolean, true));

  select * into v_card from public.cards
  where user_id = auth.uid() and card_date = p_card_date for update;

  if found then
    if v_card.entry = p_entry and v_card.is_complete = v_complete then
      return jsonb_build_object('state', 'saved', 'id', v_card.id, 'version', v_card.client_version,
        'is_complete', v_card.is_complete, 'score', v_card.score);
    end if;
    if p_client_version is null or p_client_version <> v_card.client_version then
      return jsonb_build_object('state', 'conflict', 'status', 'conflict', 'id', v_card.id,
        'server_version', v_card.client_version, 'server_entry', v_card.entry,
        'server_is_complete', v_card.is_complete, 'server_score', v_card.score);
    end if;
    insert into public.entry_revisions(card_id, user_id, client_version, entry, score)
    values (v_card.id, auth.uid(), v_card.client_version, v_card.entry, v_card.score);
    update public.cards set entry = p_entry, score = v_score, is_complete = v_complete,
      client_version = v_card.client_version + 1, center_id = v_center, batch_id = v_batch,
      last_saved_at = now() where id = v_card.id returning * into v_card;
  else
    insert into public.cards(user_id, card_date, center_id, batch_id, entry, score, is_complete, client_version)
    values (auth.uid(), p_card_date, v_center, v_batch, p_entry, v_score, v_complete, 1)
    returning * into v_card;
  end if;

  update public.profiles set last_seen_at = now(),
    last_entry_date = greatest(coalesce(last_entry_date, p_card_date), p_card_date)
  where user_id = auth.uid();
  return jsonb_build_object('state', 'saved', 'id', v_card.id, 'version', v_card.client_version,
    'is_complete', v_card.is_complete, 'score', v_card.score);
end;
$$;

revoke all on function public.save_sadhana_entry(date, jsonb, boolean, bigint) from public, anon;
grant execute on function public.save_sadhana_entry(date, jsonb, boolean, bigint) to authenticated;
