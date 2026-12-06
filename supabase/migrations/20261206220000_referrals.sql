-- "Convide um amigo": personal code; a friend who signs up with it and completes a first mission
-- earns the inviter 1 month of Pro (max 12 per year). Writes only via MFA-guarded RPCs.
-- Referral rewards are recorded as a Pro period with provider 'referral' (additive to the existing list).
alter table public.billing_subscriptions drop constraint if exists billing_subscriptions_provider_check;
alter table public.billing_subscriptions add constraint billing_subscriptions_provider_check
  check (provider = any (array['mercado_pago'::text, 'stripe'::text, 'asaas'::text, 'referral'::text]));

create table if not exists public.myryra_referral_codes (
  owner_id uuid primary key references auth.users(id) on delete cascade,
  code text not null unique check (code ~ '^[A-Z2-9]{8}$'),
  created_at timestamptz not null default now()
);
create table if not exists public.myryra_referrals (
  referred_id uuid primary key references auth.users(id) on delete cascade,
  referrer_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  qualified_at timestamptz,
  rewarded_at timestamptz,
  check (referred_id <> referrer_id)
);
create index if not exists referrals_referrer_idx on public.myryra_referrals (referrer_id);
alter table public.myryra_referral_codes enable row level security;
alter table public.myryra_referrals enable row level security;
revoke all on public.myryra_referral_codes from anon, authenticated;
revoke all on public.myryra_referrals from anon, authenticated;

create or replace function public.myryra_get_referral_code()
returns text
language plpgsql security definer set search_path to ''
as $function$
declare v_user uuid := auth.uid(); v_code text; v_try int := 0;
begin
  if v_user is null then raise exception 'Authentication required' using errcode = '28000'; end if;
  if not public.myryra_mfa_satisfied() then raise exception 'MFA_REQUIRED' using errcode = '42501'; end if;
  select code into v_code from public.myryra_referral_codes where owner_id = v_user;
  while v_code is null and v_try < 5 loop
    v_try := v_try + 1;
    begin
      insert into public.myryra_referral_codes (owner_id, code)
      values (v_user, (select string_agg(substr('ABCDEFGHJKLMNPQRSTUVWXYZ23456789', 1 + floor(random() * 32)::int, 1), '') from generate_series(1, 8)))
      returning code into v_code;
    exception when unique_violation then
      select code into v_code from public.myryra_referral_codes where owner_id = v_user;
    end;
  end loop;
  return v_code;
end;
$function$;

-- Called by the NEW user. Only accounts created in the last 7 days can be linked, once, never to themselves.
create or replace function public.myryra_claim_referral(p_code text)
returns text
language plpgsql security definer set search_path to ''
as $function$
declare v_user uuid := auth.uid(); v_referrer uuid; v_created timestamptz;
begin
  if v_user is null then raise exception 'Authentication required' using errcode = '28000'; end if;
  if not public.myryra_mfa_satisfied() then raise exception 'MFA_REQUIRED' using errcode = '42501'; end if;
  if p_code is null or upper(p_code) !~ '^[A-Z2-9]{8}$' then return 'invalid'; end if;
  select owner_id into v_referrer from public.myryra_referral_codes where code = upper(p_code);
  if v_referrer is null then return 'invalid'; end if;
  if v_referrer = v_user then return 'self'; end if;
  select created_at into v_created from auth.users where id = v_user;
  if v_created < now() - interval '7 days' then return 'expired'; end if;
  insert into public.myryra_referrals (referred_id, referrer_id) values (v_user, v_referrer) on conflict (referred_id) do nothing;
  if not found then return 'already'; end if;
  return 'linked';
end;
$function$;

-- Called by the INVITER: grants pending rewards (friend completed a mission) and returns the summary.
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
     and exists (select 1 from public.myryra_journey_missions m join public.myryra_journeys j on j.id = m.journey_id
                 where j.owner_id = f.referred_id and m.status = 'completed');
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

revoke execute on function public.myryra_get_referral_code() from public, anon;
revoke execute on function public.myryra_claim_referral(text) from public, anon;
revoke execute on function public.myryra_referral_summary() from public, anon;
grant execute on function public.myryra_get_referral_code() to authenticated;
grant execute on function public.myryra_claim_referral(text) to authenticated;
grant execute on function public.myryra_referral_summary() to authenticated;
