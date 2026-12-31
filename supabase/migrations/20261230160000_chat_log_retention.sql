-- WhatsApp/Telegram message log (id, number or chat id, account, time; never the text): kept for 90 days.
-- Only the 24h cap, the hourly code guard and idempotency read it, so older rows have no use.
-- Daily at 04:37 UTC (01:37 in São Paulo).
do $outer$
begin
  if to_regclass('cron.job') is null then return; end if; -- environments without pg_cron (HML)
  perform cron.unschedule(jobid) from cron.job where jobname = 'myryra-chat-log-retention';
  perform cron.schedule('myryra-chat-log-retention', '37 4 * * *', $job$
    delete from public.myryra_whatsapp_messages where created_at < now() - interval '90 days';
    delete from public.myryra_telegram_messages where created_at < now() - interval '90 days';
  $job$);
end
$outer$;
