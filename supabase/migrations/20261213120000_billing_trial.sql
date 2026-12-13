-- Teste grátis de 7 dias (cartão no início): a pessoa cadastra o cartão na página do Asaas, usa o plano
-- por 7 dias e a primeira cobrança acontece só no 8º dia. Cancelar antes disso = nenhuma cobrança.
-- Um teste por pessoa e por CPF/CNPJ (guardado só como HMAC). Escrita só pelo servidor (service_role).
create table if not exists public.myryra_billing_trials (
  user_id uuid primary key references auth.users(id) on delete cascade,
  doc_hmac text not null unique check (doc_hmac ~ '^[0-9a-f]{64}$'),
  plan_id text not null check (plan_id in ('pro', 'premium')),
  cycle text not null check (cycle in ('MONTHLY', 'YEARLY')),
  asaas_customer_id text not null,
  checkout_id text,
  trial_ends_on date not null,
  asaas_subscription_id text unique,
  started_at timestamptz,
  reminded_at timestamptz,
  created_at timestamptz not null default now()
);
alter table public.myryra_billing_trials enable row level security;
revoke all on public.myryra_billing_trials from anon, authenticated;

-- Liga a assinatura criada pelo checkout ao teste e dá acesso "trialing" até o fim do teste.
-- Idempotente; nunca rebaixa quem já tem um plano pago ativo.
create or replace function public.myryra_billing_start_trial(p_user uuid, p_subscription_id text, p_customer_id text, p_cycle text)
returns timestamptz
language plpgsql security definer set search_path to ''
as $function$
declare v_trial public.myryra_billing_trials%rowtype; v_end timestamptz;
begin
  if p_subscription_id !~ '^sub_[A-Za-z0-9_-]+$' or p_customer_id !~ '^cus_[A-Za-z0-9_-]+$' or p_cycle not in ('MONTHLY', 'YEARLY') then
    raise exception 'Invalid trial input' using errcode = '22023';
  end if;
  select * into v_trial from public.myryra_billing_trials where user_id = p_user for update;
  if not found or v_trial.asaas_customer_id <> p_customer_id or v_trial.cycle <> p_cycle then
    raise exception 'Trial not reserved' using errcode = 'P0002';
  end if;
  if v_trial.asaas_subscription_id is not null and v_trial.asaas_subscription_id <> p_subscription_id then
    raise exception 'Trial already linked' using errcode = '23505';
  end if;
  -- Access until the end of the last trial day (São Paulo), plus 1 day for the first charge to settle.
  v_end := ((v_trial.trial_ends_on + 1)::timestamp at time zone 'America/Sao_Paulo') + interval '1 day';
  insert into public.asaas_subscription_links (asaas_subscription_id, user_id, asaas_customer_id, plan_id, cycle)
  values (p_subscription_id, p_user, p_customer_id, v_trial.plan_id, v_trial.cycle)
  on conflict (asaas_subscription_id) do nothing;
  update public.myryra_billing_trials set asaas_subscription_id = p_subscription_id, started_at = coalesce(started_at, now()) where user_id = p_user;
  insert into public.billing_subscriptions (user_id, plan_id, status, provider, provider_subscription_id, current_period_end, cancel_at_period_end)
  values (p_user, v_trial.plan_id, 'trialing', 'asaas', p_subscription_id, v_end, false)
  on conflict (user_id) do update
    set plan_id = excluded.plan_id, status = 'trialing', provider = 'asaas', provider_subscription_id = excluded.provider_subscription_id,
        current_period_end = excluded.current_period_end, cancel_at_period_end = false, updated_at = now()
    where not (public.billing_subscriptions.status = 'active' and public.billing_subscriptions.provider = 'asaas'
               and public.billing_subscriptions.current_period_end > now());
  return v_end;
end;
$function$;
revoke execute on function public.myryra_billing_start_trial(uuid, text, text, text) from public, anon, authenticated;
grant execute on function public.myryra_billing_start_trial(uuid, text, text, text) to service_role;

alter table public.myryra_push_log drop constraint if exists myryra_push_log_kind_check;
alter table public.myryra_push_log add constraint myryra_push_log_kind_check
  check (kind = any (array['leave','prep','test','review','weekly_email','buddy_nudge','cheer','lesson','companion','price_check','routine','trial']));
