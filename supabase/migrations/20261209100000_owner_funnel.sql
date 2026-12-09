-- Painel do dono: funil agregado por semana de cadastro (somente contagens, sem dados pessoais).
-- Executável apenas pelo service_role; a rota /api/owner/funnel confere MYRYRA_OWNER_EMAILS antes.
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
      'active_7d', (select count(distinct uid) from activity where at >= now() - interval '7 days'),
      'paying_pro', (select count(*) from public.billing_subscriptions where status in ('active','trialing') and plan_id = 'pro'),
      'paying_premium', (select count(*) from public.billing_subscriptions where status in ('active','trialing') and plan_id = 'premium')
    )
  );
$$;

revoke all on function public.myryra_owner_funnel(integer) from public, anon, authenticated;
grant execute on function public.myryra_owner_funnel(integer) to service_role;
