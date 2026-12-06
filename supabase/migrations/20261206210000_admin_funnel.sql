-- Aggregated product funnel by weekly signup cohort. Counts only — no personal data leaves the database.
-- "Voltou em 7 dias" is approximated by a sign-in at least 7 days after signup (auth.users.last_sign_in_at).
create or replace function public.myryra_admin_funnel(p_weeks integer default 8)
returns table (cohort_week date, signups integer, first_dream integer, first_mission integer, returned_d7 integer, subscribed integer)
language sql security definer set search_path to ''
as $function$
  with users as (
    select u.id, date_trunc('week', u.created_at at time zone 'America/Sao_Paulo')::date as cohort_week,
           u.created_at, u.last_sign_in_at
    from auth.users u
    where u.created_at >= now() - make_interval(weeks => greatest(1, least(p_weeks, 52)))
      and u.email not like 'qa-%@example.invalid'
  )
  select u.cohort_week,
         count(*)::int,
         count(*) filter (where exists (select 1 from public.myryra_journeys j where j.owner_id = u.id))::int,
         count(*) filter (where exists (select 1 from public.myryra_journey_missions m join public.myryra_journeys j on j.id = m.journey_id
                                        where j.owner_id = u.id and m.status = 'completed'))::int,
         count(*) filter (where u.last_sign_in_at >= u.created_at + interval '7 days')::int,
         count(*) filter (where exists (select 1 from public.billing_subscriptions b where b.user_id = u.id and b.provider = 'asaas'
                                        and b.status in ('active', 'trialing')))::int
  from users u
  group by u.cohort_week
  order by u.cohort_week desc;
$function$;
revoke execute on function public.myryra_admin_funnel(integer) from public, anon, authenticated;
grant execute on function public.myryra_admin_funnel(integer) to service_role;
