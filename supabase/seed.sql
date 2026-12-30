-- Local TEST_ONLY fixtures. No production score chart or syllabus is invented here.
insert into public.centers(id, name) values
  ('10000000-0000-0000-0000-000000000001', 'TEST_ONLY Mumbai Center'),
  ('10000000-0000-0000-0000-000000000002', 'TEST_ONLY Pune Center')
on conflict (id) do nothing;

insert into public.batches(id, center_id, name, exclude_from_averages) values
  ('20000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', 'TEST_ONLY Batch A', false),
  ('20000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-000000000001', 'TEST_ONLY Sahadev', true),
  ('20000000-0000-0000-0000-000000000003', '10000000-0000-0000-0000-000000000002', 'TEST_ONLY Batch B', false)
on conflict (id) do nothing;

insert into public.score_rules(batch_id, effective_from, rules) values
  ('20000000-0000-0000-0000-000000000001', '2026-01-01', '{"required_fields":["sleep","wake"],"test_only":true}'),
  ('20000000-0000-0000-0000-000000000002', '2026-01-01', '{"required_fields":["sleep","wake"],"test_only":true}'),
  ('20000000-0000-0000-0000-000000000003', '2026-01-01', '{"required_fields":["sleep","wake"],"test_only":true}')
on conflict (batch_id, effective_from) do nothing;

insert into auth.users(id, instance_id, aud, role, email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data)
values
  ('30000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'devotee@test.invalid', crypt('TEST_ONLY_password', gen_salt('bf')), now(), '{"provider":"email","providers":["email"]}', '{}'),
  ('30000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'pending@test.invalid', crypt('TEST_ONLY_password', gen_salt('bf')), now(), '{"provider":"email","providers":["email"]}', '{}'),
  ('30000000-0000-0000-0000-000000000003', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'suspended@test.invalid', crypt('TEST_ONLY_password', gen_salt('bf')), now(), '{"provider":"email","providers":["email"]}', '{}'),
  ('30000000-0000-0000-0000-000000000004', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'expired@test.invalid', crypt('TEST_ONLY_password', gen_salt('bf')), now(), '{"provider":"email","providers":["email"]}', '{}'),
  ('30000000-0000-0000-0000-000000000005', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'minor@test.invalid', crypt('TEST_ONLY_password', gen_salt('bf')), now(), '{"provider":"email","providers":["email"]}', '{}'),
  ('30000000-0000-0000-0000-000000000006', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'inchargetest1@test.invalid', crypt('TEST_ONLY_password', gen_salt('bf')), now(), '{"provider":"email","providers":["email"]}', '{}'),
  ('30000000-0000-0000-0000-000000000007', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'inchargetest2@test.invalid', crypt('TEST_ONLY_password', gen_salt('bf')), now(), '{"provider":"email","providers":["email"]}', '{}'),
  ('30000000-0000-0000-0000-000000000008', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'admin1@test.invalid', crypt('TEST_ONLY_password', gen_salt('bf')), now(), '{"provider":"email","providers":["email"]}', '{}'),
  ('30000000-0000-0000-0000-000000000009', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'admin2@test.invalid', crypt('TEST_ONLY_password', gen_salt('bf')), now(), '{"provider":"email","providers":["email"]}', '{}')
on conflict (id) do update set instance_id = excluded.instance_id;

-- GoTrue scans token columns as strings; initialize the local fixtures instead of
-- leaving manual-seed NULLs that make the Auth API fail before password checking.
update auth.users
set instance_id = '00000000-0000-0000-0000-000000000000',
    confirmation_token = coalesce(confirmation_token, ''),
    recovery_token = coalesce(recovery_token, ''),
    email_change_token_new = coalesce(email_change_token_new, ''),
    email_change = coalesce(email_change, ''),
    phone_change = coalesce(phone_change, ''),
    phone_change_token = coalesce(phone_change_token, ''),
    reauthentication_token = coalesce(reauthentication_token, ''),
    email_change_token_current = coalesce(email_change_token_current, ''),
    created_at = coalesce(created_at, now()),
    updated_at = coalesce(updated_at, now())
where email like '%test.invalid';

insert into public.profiles(user_id, email, full_name, birth_date, status, center_id, batch_id, joined_on, access_until)
values
  ('30000000-0000-0000-0000-000000000001', 'devotee@test.invalid', 'TEST_ONLY Devotee', '1990-01-01', 'active', '10000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001', current_date - 30, null),
  ('30000000-0000-0000-0000-000000000002', 'pending@test.invalid', 'TEST_ONLY Pending', '1990-01-01', 'pending', null, null, null, null),
  ('30000000-0000-0000-0000-000000000003', 'suspended@test.invalid', 'TEST_ONLY Suspended', '1990-01-01', 'suspended', '10000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001', current_date - 60, null),
  ('30000000-0000-0000-0000-000000000004', 'expired@test.invalid', 'TEST_ONLY Expired', '1990-01-01', 'expired', '10000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001', current_date - 90, current_date - 1),
  ('30000000-0000-0000-0000-000000000005', 'minor@test.invalid', 'TEST_ONLY Under Eighteen', (current_date - interval '15 years')::date, 'pending', null, null, null, null),
  ('30000000-0000-0000-0000-000000000006', 'inchargetest1@test.invalid', 'TEST_ONLY In Charge One', '1985-01-01', 'active', '10000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001', current_date - 365, null),
  ('30000000-0000-0000-0000-000000000007', 'inchargetest2@test.invalid', 'TEST_ONLY In Charge Two', '1985-01-01', 'active', '10000000-0000-0000-0000-000000000002', '20000000-0000-0000-0000-000000000003', current_date - 365, null),
  ('30000000-0000-0000-0000-000000000008', 'admin1@test.invalid', 'TEST_ONLY Admin One', '1980-01-01', 'active', '10000000-0000-0000-0000-000000000001', null, current_date - 365, null),
  ('30000000-0000-0000-0000-000000000009', 'admin2@test.invalid', 'TEST_ONLY Admin Two', '1980-01-01', 'active', '10000000-0000-0000-0000-000000000002', null, current_date - 365, null)
on conflict (user_id) do update set
  email = excluded.email,
  full_name = excluded.full_name,
  birth_date = excluded.birth_date,
  status = excluded.status,
  center_id = excluded.center_id,
  batch_id = excluded.batch_id,
  joined_on = excluded.joined_on,
  access_until = excluded.access_until;

insert into public.staff_members(user_id, role, center_id, totp_enrolled_at) values
  ('30000000-0000-0000-0000-000000000006', 'in_charge', '10000000-0000-0000-0000-000000000001', now()),
  ('30000000-0000-0000-0000-000000000007', 'in_charge', '10000000-0000-0000-0000-000000000002', now()),
  ('30000000-0000-0000-0000-000000000008', 'admin', null, now()),
  ('30000000-0000-0000-0000-000000000009', 'admin', null, now())
on conflict (user_id) do nothing;

insert into public.devotee_assignments(user_id, from_date, center_id, batch_id) values
  ('30000000-0000-0000-0000-000000000001', current_date - 30, '10000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001')
on conflict do nothing;

insert into public.legal_documents(kind, version, body, published_at) values
  ('privacy', 'TEST_ONLY-1', 'Privacy Policy [organization name] [grievance email]', now()),
  ('terms', 'TEST_ONLY-1', 'Terms of Use [organization name] [effective date]', now())
on conflict (kind) do update set version = excluded.version, body = excluded.body, published_at = excluded.published_at;
