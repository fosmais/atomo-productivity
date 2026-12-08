-- Parceiro de compromisso: weekly nudge to the partner and the partner's daily cheer reuse the push log ("send once").
alter table public.myryra_push_log drop constraint if exists myryra_push_log_kind_check;
alter table public.myryra_push_log add constraint myryra_push_log_kind_check check (kind = any (array['leave','prep','test','review','weekly_email','buddy_nudge','cheer']));
