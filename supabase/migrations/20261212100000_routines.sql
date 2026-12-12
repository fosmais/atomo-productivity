-- Rotinas da MIKA: automações prontas que a pessoa liga, com horário e dia escolhidos.
-- Leitura pelo dono (RLS); criar/alterar só pela API no servidor, que aplica o limite do plano.
create table if not exists public.myryra_routines (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  template text not null check (template in ('bom_dia','fechar_dia','resumo_semana','cofrinho','volta_suave','estudar','tarefas_semana','pausa')),
  enabled boolean not null default true,
  hour smallint not null check (hour between 5 and 22),
  weekday smallint check (weekday between 0 and 6),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (owner_id, template)
);
create index if not exists myryra_routines_due_idx on public.myryra_routines(hour) where enabled;

create table if not exists public.myryra_routine_runs (
  id uuid primary key default gen_random_uuid(),
  routine_id uuid not null references public.myryra_routines(id) on delete cascade,
  owner_id uuid not null references auth.users(id) on delete cascade,
  run_date date not null,
  summary text not null check (char_length(summary) <= 300),
  created_at timestamptz not null default now(),
  unique (routine_id, run_date)
);
create index if not exists myryra_routine_runs_owner_idx on public.myryra_routine_runs(owner_id, created_at desc);

alter table public.myryra_routines enable row level security;
alter table public.myryra_routine_runs enable row level security;
create policy routines_owner_select on public.myryra_routines for select to authenticated using ((select auth.uid()) = owner_id);
create policy routine_runs_owner_select on public.myryra_routine_runs for select to authenticated using ((select auth.uid()) = owner_id);
revoke all on public.myryra_routines, public.myryra_routine_runs from anon, authenticated;
grant select on public.myryra_routines, public.myryra_routine_runs to authenticated;

alter table public.myryra_push_log drop constraint if exists myryra_push_log_kind_check;
alter table public.myryra_push_log add constraint myryra_push_log_kind_check
  check (kind = any (array['leave','prep','test','review','weekly_email','buddy_nudge','cheer','lesson','companion','price_check','routine']));
