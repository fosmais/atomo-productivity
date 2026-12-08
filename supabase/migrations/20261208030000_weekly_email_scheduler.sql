-- Sunday summary e-mail at ~18h40 São Paulo (two runs 10 min apart; each person once per week). Needs the Vault secret.
do $outer$
begin
  if exists (select 1 from vault.secrets where name = 'myryra_push_cron_secret') then
    perform cron.unschedule(jobid) from cron.job where jobname = 'myryra-weekly-email';
    perform cron.schedule('myryra-weekly-email', '41,51 21 * * 0', $job$
      select net.http_post(
        url := 'https://www.myryra.com/api/email/weekly',
        headers := jsonb_build_object('Content-Type', 'application/json',
          'Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'myryra_push_cron_secret')),
        body := '{}'::jsonb,
        timeout_milliseconds := 60000)
    $job$);
  end if;
end
$outer$;
