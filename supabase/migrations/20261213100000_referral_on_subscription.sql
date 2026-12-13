-- "Indique um amigo": o mês de Pro passa a valer quando o amigo ASSINA (Pro ou Premium pago), não mais
-- na primeira missão, para evitar contas falsas. Indicações já qualificadas pela regra antiga continuam valendo.
-- Called by the INVITER: grants pending rewards (friend has a paid Pro/Premium subscription) and returns the summary.
create or replace function public.myryra_referral_summary()
returns table (invited integer, qualified integer, rewarded integer)
language plpgsql security definer set search_path to ''
as $function$
declare v_user uuid := auth.uid(); r record; v_year_count int; v_paid boolean;
begin
  if v_user is null then raise exception 'Authentication required' using errcode = '28000'; end if;
  if not public.myryra_mfa_satisfied() then raise exception 'MFA_REQUIRED' using errcode = '42501'; end if;
  update public.myryra_referrals f set qualified_at = now()
   where f.referrer_id = v_user and f.qualified_at is null
     and exists (select 1 from public.billing_subscriptions b
                 where b.user_id = f.referred_id and b.provider = 'asaas' and b.plan_id in ('pro', 'premium')
                   and b.status = 'active' and b.current_period_end > now());  -- paid, not a free trial
  select exists (select 1 from public.billing_subscriptions b where b.user_id = v_user and b.provider = 'asaas'
                 and b.status in ('active', 'trialing') and b.current_period_end > now()) into v_paid;
  for r in select f.referred_id from public.myryra_referrals f
            where f.referrer_id = v_user and f.qualified_at is not null and f.rewarded_at is null
            order by f.qualified_at for update loop
    select count(*) into v_year_count from public.myryra_referrals
     where referrer_id = v_user and rewarded_at > now() - interval '1 year';
    exit when v_year_count >= 12 or v_paid;  -- paying subscribers keep credits pending (no double benefit)
    insert into public.billing_subscriptions (user_id, plan_id, status, provider, provider_subscription_id, current_period_end, cancel_at_period_end)
    values (v_user, 'pro', 'active', 'referral', null, now() + interval '30 days', true)
    on conflict (user_id) do update
      set plan_id = 'pro', status = 'active', provider = 'referral', cancel_at_period_end = true,
          current_period_end = greatest(coalesce(public.billing_subscriptions.current_period_end, now()), now()) + interval '30 days',
          updated_at = now();
    update public.myryra_referrals set rewarded_at = now() where referred_id = r.referred_id;
  end loop;
  return query select count(*)::int, count(qualified_at)::int, count(rewarded_at)::int
    from public.myryra_referrals where referrer_id = v_user;
end;
$function$;

revoke execute on function public.myryra_referral_summary() from public, anon;
grant execute on function public.myryra_referral_summary() to authenticated;
