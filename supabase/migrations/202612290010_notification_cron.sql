-- Supabase-hosted scheduling. The jobs read URL and secret from Vault at run time;
-- no service credential is stored in migration text or client code.
do $$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    execute 'create extension if not exists pg_cron with schema extensions';
  end if;
  if exists (select 1 from pg_available_extensions where name = 'pg_net') then
    execute 'create extension if not exists pg_net with schema extensions';
  end if;
end;
$$;

do $$
begin
  if to_regclass('cron.job') is not null and to_regclass('vault.decrypted_secrets') is not null then
    perform cron.schedule(
      'sadhana-send-push-every-minute',
      '* * * * *',
      $job$
        select net.http_post(
          url := (select decrypted_secret from vault.decrypted_secrets where name = 'sadhana_functions_base_url') || '/functions/v1/send-push',
          headers := jsonb_build_object('Content-Type', 'application/json', 'x-cron-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'sadhana_cron_shared_secret')),
          body := '{}'::jsonb
        )
      $job$
    );
    perform cron.schedule('sadhana-reminders-1930-ist', '30 13 * * *', $job$select net.http_post(
      url := (select decrypted_secret from vault.decrypted_secrets where name = 'sadhana_functions_base_url') || '/functions/v1/send-reminders',
      headers := jsonb_build_object('Content-Type', 'application/json', 'x-cron-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'sadhana_cron_shared_secret')),
      body := '{"slot":"13:30"}'::jsonb
    )$job$);
    perform cron.schedule('sadhana-reminders-2100-ist', '30 15 * * *', $job$select net.http_post(
      url := (select decrypted_secret from vault.decrypted_secrets where name = 'sadhana_functions_base_url') || '/functions/v1/send-reminders',
      headers := jsonb_build_object('Content-Type', 'application/json', 'x-cron-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'sadhana_cron_shared_secret')),
      body := '{"slot":"15:30"}'::jsonb
    )$job$);
    perform cron.schedule('sadhana-reminders-2230-ist', '0 17 * * *', $job$select net.http_post(
      url := (select decrypted_secret from vault.decrypted_secrets where name = 'sadhana_functions_base_url') || '/functions/v1/send-reminders',
      headers := jsonb_build_object('Content-Type', 'application/json', 'x-cron-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'sadhana_cron_shared_secret')),
      body := '{"slot":"17:00"}'::jsonb
    )$job$);
  end if;
exception when duplicate_object then
  null;
end;
$$;
