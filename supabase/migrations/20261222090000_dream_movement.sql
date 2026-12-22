-- "Sonho em movimento": each journey step gets a budget and a small action that fits the
-- agenda, and the journey can be tied to a savings goal (the same "cofrinho" as Organiza).
-- Owner-only through RLS; no security definer functions are needed.

create table if not exists public.myryra_dream_step_plans (
  mission_id uuid primary key references public.myryra_journey_missions(id) on delete cascade,
  journey_id uuid not null references public.myryra_journeys(id) on delete cascade,
  owner_id uuid not null references auth.users(id) on delete cascade,
  cost_cents bigint not null default 0,
  small_action text,
  action_minutes smallint not null default 10,
  updated_at timestamptz not null default now(),
  constraint dream_step_cost check (cost_cents between 0 and 10000000000),
  constraint dream_step_action_len check (small_action is null or char_length(btrim(small_action)) between 3 and 120),
  constraint dream_step_minutes check (action_minutes between 5 and 60)
);
create index if not exists dream_step_plans_journey_idx on public.myryra_dream_step_plans (journey_id);

create table if not exists public.myryra_dream_money (
  journey_id uuid primary key references public.myryra_journeys(id) on delete cascade,
  owner_id uuid not null references auth.users(id) on delete cascade,
  finance_goal_id uuid references public.myryra_finance_goals(id) on delete set null,
  updated_at timestamptz not null default now()
);

alter table public.myryra_dream_step_plans enable row level security;
alter table public.myryra_dream_money enable row level security;
revoke all on public.myryra_dream_step_plans, public.myryra_dream_money from anon, authenticated;

-- A step plan belongs to the journey owner, and its mission must belong to that journey.
drop policy if exists dream_step_plans_owner on public.myryra_dream_step_plans;
create policy dream_step_plans_owner on public.myryra_dream_step_plans for all to authenticated
  using ((select auth.uid()) = owner_id)
  with check (
    (select auth.uid()) = owner_id
    and exists (
      select 1 from public.myryra_journey_missions m
      join public.myryra_journeys j on j.id = m.journey_id
      where m.id = mission_id and m.journey_id = myryra_dream_step_plans.journey_id and j.owner_id = (select auth.uid())
    )
  );

-- The money link: own journey and, when set, own savings goal.
drop policy if exists dream_money_owner on public.myryra_dream_money;
create policy dream_money_owner on public.myryra_dream_money for all to authenticated
  using ((select auth.uid()) = owner_id)
  with check (
    (select auth.uid()) = owner_id
    and exists (select 1 from public.myryra_journeys j where j.id = journey_id and j.owner_id = (select auth.uid()))
    and (finance_goal_id is null or exists (select 1 from public.myryra_finance_goals g where g.id = finance_goal_id and g.user_id = (select auth.uid())))
  );

grant select, insert, update, delete on public.myryra_dream_step_plans, public.myryra_dream_money to authenticated;
