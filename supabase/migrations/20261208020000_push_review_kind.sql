-- Review reminders (1/3/7 days after a lesson) and the weekly e-mail reuse the push log for "send once".
alter table public.myryra_push_log drop constraint if exists myryra_push_log_kind_check;
alter table public.myryra_push_log add constraint myryra_push_log_kind_check check (kind = any (array['leave','prep','test','review','weekly_email']));
