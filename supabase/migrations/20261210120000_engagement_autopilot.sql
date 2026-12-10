-- Engajamento: check-in diário da MIKA (push "companion", no máximo 1 por dia) e
-- piloto automático das missões atrasadas (por jornada, ligado por padrão, a pessoa desliga).
alter table public.myryra_journeys add column if not exists autopilot boolean not null default true;

alter table public.myryra_push_log drop constraint if exists myryra_push_log_kind_check;
alter table public.myryra_push_log add constraint myryra_push_log_kind_check
  check (kind = any (array['leave','prep','test','review','weekly_email','buddy_nudge','cheer','lesson','companion','price_check']));
