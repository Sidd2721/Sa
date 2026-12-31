-- Forward migration: ensure legacy TEST batches (TEST Batch A, TEST Sahadev, TEST Batch B)
-- have active official_v1 score_rules starting 2026-12-28 so accounts not yet moved
-- to the 10 named batches do not fail card saves with score_rule_missing.

do $$
declare
  v_nakula jsonb := '{
    "scoring_model": "official_v1",
    "schema_version": 2,
    "test_only": false,
    "rest_band": "A",
    "morning_enabled": true,
    "exclude_from_averages": false,
    "chanting_target": 16,
    "wake_bands": null,
    "chanting_bands": null,
    "preaching_daily_target": null,
    "morning_marks": {"mangal_aarti":10,"narasimha_aarti":5,"tulasi_aarti":5,"guru_puja":5,"morning_class":20},
    "required_fields": ["sleep","wake","chanting","day_rest"],
    "weekly_targets": {"reading":150,"sp_lecture":60,"sm_lecture":null,"gs_ns_class":null,"brahmachari_class":null,"seva":120,"preaching":null,"sloka":1},
    "validation": {"min_schema_version":2,"chanting_min":0,"chanting_max":192,"sloka_min":0,"sloka_max":20,"minute_min":0,"minute_max":960,"total_minutes_max":1440}
  }'::jsonb;
  v_sahadev jsonb := '{
    "scoring_model": "official_v1",
    "schema_version": 2,
    "test_only": false,
    "rest_band": null,
    "morning_enabled": false,
    "exclude_from_averages": true,
    "chanting_target": 16,
    "wake_bands": null,
    "chanting_bands": null,
    "preaching_daily_target": null,
    "morning_marks": {"mangal_aarti":10,"narasimha_aarti":5,"tulasi_aarti":5,"guru_puja":5,"morning_class":20},
    "required_fields": ["sleep","wake","chanting"],
    "weekly_targets": {"reading":60,"sp_lecture":60,"sm_lecture":null,"gs_ns_class":null,"brahmachari_class":null,"seva":60,"preaching":null,"sloka":1},
    "validation": {"min_schema_version":2,"chanting_min":0,"chanting_max":192,"sloka_min":0,"sloka_max":20,"minute_min":0,"minute_max":960,"total_minutes_max":1440}
  }'::jsonb;
  v_row record;
begin
  for v_row in
    select b.id, b.name
    from public.batches b
    where b.id in (
      '20000000-0000-0000-0000-000000000001'::uuid,
      '20000000-0000-0000-0000-000000000002'::uuid,
      '20000000-0000-0000-0000-000000000003'::uuid
    )
  loop
    update public.score_rules
    set effective_to = '2026-12-27'::date
    where batch_id = v_row.id
      and effective_from < '2026-12-28'::date
      and (effective_to is null or effective_to >= '2026-12-28'::date);

    if not exists (
      select 1 from public.score_rules
      where batch_id = v_row.id
        and effective_from <= '2026-12-28'::date
        and (effective_to is null or effective_to >= '2026-12-28'::date)
    ) then
      insert into public.score_rules(batch_id, effective_from, effective_to, rules)
      values (
        v_row.id,
        '2026-12-28'::date,
        null,
        (case
          when v_row.id = '20000000-0000-0000-0000-000000000002'::uuid then v_sahadev
          else v_nakula
        end) || jsonb_build_object('batch_name', v_row.name)
      );
    end if;
  end loop;
end;
$$;
