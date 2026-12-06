-- Every 5 minutes the database calls the MYRYRA push dispatcher.
-- The bearer secret lives only in Supabase Vault (name: myryra_push_cron_secret) and in Vercel (PUSH_CRON_SECRET);
-- it is created outside Git. Without the Vault secret, no job is scheduled.
create extension if not exists pg_net;
create extension if not exists pg_cron;

do $outer$
begin
  if exists (select 1 from vault.secrets where name = 'myryra_push_cron_secret') then
    perform cron.unschedule(jobid) from cron.job where jobname = 'myryra-push-dispatch';
    perform cron.schedule('myryra-push-dispatch', '*/5 * * * *', $job$
      select net.http_post(
        url := 'https://www.myryra.com/api/push/dispatch',
        headers := jsonb_build_object('Content-Type', 'application/json',
          'Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'myryra_push_cron_secret')),
        body := '{}'::jsonb,
        timeout_milliseconds := 25000)
    $job$);
  end if;
end
$outer$;
