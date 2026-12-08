-- Trilha de aulas: reminder ~15 min before a scheduled MIKA Professora lesson, sent once (push log).
alter table public.myryra_push_log drop constraint if exists myryra_push_log_kind_check;
alter table public.myryra_push_log add constraint myryra_push_log_kind_check check (kind = any (array['leave','prep','test','review','weekly_email','buddy_nudge','cheer','lesson']));
