-- Daily cleanup of the scheduler history (applied in PROD 07/12 with owner authorization).
do $outer$
begin
  perform cron.unschedule(jobid) from cron.job where jobname = 'myryra-cron-history-cleanup';
  perform cron.schedule('myryra-cron-history-cleanup', '17 4 * * *', $job$
    delete from cron.job_run_details where end_time < now() - interval '7 days'
  $job$);
end
$outer$;
