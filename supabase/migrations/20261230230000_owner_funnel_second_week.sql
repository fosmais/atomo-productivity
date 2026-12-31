-- Painel do dono: passa a contar o que se faz junto (Tá combinado, Casa, Primeiro passo juntos, Dupla de meta) e a agenda/tarefas,
-- e mede quem volta na segunda semana (dias 7 a 14), separando quem usa com outra pessoa.
-- Só contagens, sem dados pessoais. Continua executável apenas pelo service_role.
create or replace function public.myryra_owner_funnel(p_weeks integer default 8)
returns jsonb
language sql
stable
security definer
set search_path = public, auth, pg_temp
as $$
  with params as (
    select greatest(1, least(coalesce(p_weeks, 8), 26)) as weeks
  ),
  cohort as (
    select u.id, u.created_at, date_trunc('week', u.created_at at time zone 'America/Sao_Paulo')::date as week
    from auth.users u, params p
    where u.created_at >= date_trunc('week', now() at time zone 'America/Sao_Paulo') - make_interval(weeks => p.weeks - 1)
  ),
  activity as (
    select user_id as uid, created_at as at from public.myka_messages where role = 'user'
    union all select owner_id, created_at from public.mika_teacher_messages
    union all select owner_id, created_at from public.myryra_companion_messages
    union all select owner_id, created_at from public.myryra_journeys
    union all select j.owner_id, m.completed_at from public.myryra_journey_missions m join public.myryra_journeys j on j.id = m.journey_id where m.completed_at is not null
    union all select user_id, created_at from public.events
    -- "Semana de dd/mm" lists are written by a routine, not by the person.
    union all select k.user_id, k.created_at from public.tasks k
      where not exists (select 1 from public.plans p where p.id = k.plan_id and p.title ~ '^Semana de [0-9]{2}/[0-9]{2}$')
    union all select created_by, created_at from public.myryra_household_tasks where created_by is not null
    union all select user_id, done_at from public.myryra_household_task_log where user_id is not null
    union all select owner_id, created_at from public.myryra_together_steps
    union all select owner_id, created_at from public.myryra_deals
  ),
  -- Expired group plans are deleted (privacy), so older ones are not counted here.
  -- Really together: a group plan somebody answered, a house with 2 or more people, a first step or a goal partner that the other person accepted.
  shared as (
    select m.user_id as uid from public.myryra_household_members m
      where (select count(*) from public.myryra_household_members x where x.household_id = m.household_id) >= 2
    union select d.owner_id from public.myryra_deals d where d.final_people >= 2 or exists (select 1 from public.myryra_deal_replies r where r.deal_id = d.id)
    union select owner_id from public.myryra_together_steps where accepted_at is not null
    union select owner_id from public.myryra_journey_buddies where accepted_at is not null and ended_at is null
    union select buddy_id from public.myryra_journey_buddies where accepted_at is not null and ended_at is null and buddy_id is not null
  ),
  second_week as (
    select u.id, u.id in (select uid from shared) as together,
      exists (select 1 from activity a where a.uid = u.id and a.at >= u.created_at + interval '7 days' and a.at < u.created_at + interval '14 days') as returned
    from auth.users u where u.created_at <= now() - interval '14 days'
  ),
  per_user as (
    select c.week, c.id,
      exists (select 1 from public.myryra_journeys j where j.owner_id = c.id) as journey,
      exists (select 1 from public.myryra_journey_missions m join public.myryra_journeys j on j.id = m.journey_id where j.owner_id = c.id and m.completed_at is not null) as mission,
      exists (select 1 from public.mika_teacher_sessions s where s.owner_id = c.id) as lesson,
      (c.created_at <= now() - interval '7 days') as d7_eligible,
      exists (select 1 from activity a where a.uid = c.id and a.at >= c.created_at + interval '7 days' and a.at < c.created_at + interval '14 days') as d7,
      exists (select 1 from public.billing_subscriptions b where b.user_id = c.id and b.status in ('active','trialing') and b.plan_id in ('pro','premium')) as paid
    from cohort c
  ),
  weeks as (
    select week,
      count(*) as signups,
      count(*) filter (where journey) as journey,
      count(*) filter (where mission) as mission,
      count(*) filter (where lesson) as lesson,
      count(*) filter (where d7_eligible) as d7_eligible,
      count(*) filter (where d7_eligible and d7) as d7,
      count(*) filter (where paid) as paid
    from per_user group by week
  )
  select jsonb_build_object(
    'generated_at', now(),
    'weeks', coalesce((select jsonb_agg(to_jsonb(w) order by w.week desc) from weeks w), '[]'::jsonb),
    'totals', jsonb_build_object(
      'users', (select count(*) from auth.users),
      'week2_eligible', (select count(*) from second_week),
      'week2_returned', (select count(*) from second_week where returned),
      'together_people', (select count(*) from shared),
      'together_week2_eligible', (select count(*) from second_week where together),
      'together_week2_returned', (select count(*) from second_week where together and returned),
      'active_7d', (select count(distinct uid) from activity where at >= now() - interval '7 days'),
      'paying_pro', (select count(*) from public.billing_subscriptions where status in ('active','trialing') and plan_id = 'pro'),
      'paying_premium', (select count(*) from public.billing_subscriptions where status in ('active','trialing') and plan_id = 'premium')
    )
  );
$$;

revoke all on function public.myryra_owner_funnel(integer) from public, anon, authenticated;
grant execute on function public.myryra_owner_funnel(integer) to service_role;
