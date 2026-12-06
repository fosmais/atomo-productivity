-- MYRYRA — Checkout de assinaturas (Asaas): ciclo mensal/anual, pagamento à escolha do cliente
-- (Pix, boleto ou cartão na página do Asaas) e ativação idempotente do plano após pagamento VERIFICADO.

alter table public.asaas_subscription_links
  add column if not exists cycle text not null default 'MONTHLY',
  add column if not exists canceled_at timestamptz;
alter table public.asaas_subscription_links drop constraint if exists asaas_subscription_links_cycle_check;
alter table public.asaas_subscription_links add constraint asaas_subscription_links_cycle_check check (cycle in ('MONTHLY', 'YEARLY'));

-- 'UNDEFINED' = the customer chooses Pix, boleto or card on the Asaas payment page.
-- Older constraint name from the original provisioning migration (PIX/CREDIT_CARD only).
alter table public.asaas_provisioning_operations drop constraint if exists asaas_provisioning_expected_billing_chk;
alter table public.asaas_provisioning_operations drop constraint if exists asaas_provisioning_operations_expected_billing_type_check;
alter table public.asaas_provisioning_operations add constraint asaas_provisioning_operations_expected_billing_type_check
  check (expected_billing_type is null or expected_billing_type in ('PIX', 'CREDIT_CARD', 'BOLETO', 'UNDEFINED'));

-- Each verified payment activates (or extends) access exactly once.
create table if not exists public.billing_payment_activations (
  payment_id text primary key check (payment_id ~ '^pay_[A-Za-z0-9]+$'),
  asaas_subscription_id text not null references public.asaas_subscription_links(asaas_subscription_id),
  user_id uuid not null references auth.users(id) on delete cascade,
  period_end timestamptz not null,
  created_at timestamptz not null default now()
);
alter table public.billing_payment_activations enable row level security;
revoke all on public.billing_payment_activations from anon, authenticated;

create or replace function public.myryra_billing_activate_payment(p_payment_id text, p_subscription_id text, p_due_date date)
returns timestamptz
language plpgsql security definer set search_path to ''
as $function$
declare
  v_link public.asaas_subscription_links%rowtype;
  v_end timestamptz;
  v_existing timestamptz;
begin
  if p_payment_id !~ '^pay_[A-Za-z0-9]+$' or p_subscription_id !~ '^sub_[A-Za-z0-9]+$' or p_due_date is null then
    raise exception 'Invalid activation input' using errcode = '22023';
  end if;
  select period_end into v_existing from public.billing_payment_activations where payment_id = p_payment_id;
  if found then return v_existing; end if;   -- idempotent

  select * into v_link from public.asaas_subscription_links where asaas_subscription_id = p_subscription_id for update;
  if not found then raise exception 'Unknown subscription' using errcode = 'P0002'; end if;

  -- Access until the next due date, plus 3 days of grace for payment processing.
  v_end := (p_due_date::timestamp at time zone 'America/Sao_Paulo')
           + case when v_link.cycle = 'YEARLY' then interval '1 year' else interval '1 month' end
           + interval '3 days';

  insert into public.billing_payment_activations (payment_id, asaas_subscription_id, user_id, period_end)
  values (p_payment_id, p_subscription_id, v_link.user_id, v_end);

  insert into public.billing_subscriptions (user_id, plan_id, status, provider, provider_subscription_id, current_period_end, cancel_at_period_end)
  values (v_link.user_id, v_link.plan_id, 'active', 'asaas', p_subscription_id, v_end, v_link.canceled_at is not null)
  on conflict (user_id) do update
    set plan_id = excluded.plan_id, status = 'active', provider = 'asaas',
        provider_subscription_id = excluded.provider_subscription_id,
        current_period_end = greatest(coalesce(public.billing_subscriptions.current_period_end, excluded.current_period_end), excluded.current_period_end),
        cancel_at_period_end = excluded.cancel_at_period_end,
        updated_at = now();
  return v_end;
end;
$function$;

-- Cancellation keeps access until the paid period ends (no further charges).
create or replace function public.myryra_billing_mark_canceled(p_subscription_id text)
returns boolean
language plpgsql security definer set search_path to ''
as $function$
declare v_count integer;
begin
  update public.asaas_subscription_links set canceled_at = coalesce(canceled_at, now()) where asaas_subscription_id = p_subscription_id;
  get diagnostics v_count = row_count;
  update public.billing_subscriptions set cancel_at_period_end = true, updated_at = now()
   where provider = 'asaas' and provider_subscription_id = p_subscription_id;
  return v_count > 0;
end;
$function$;

revoke execute on function public.myryra_billing_activate_payment(text, text, date) from public, anon, authenticated;
revoke execute on function public.myryra_billing_mark_canceled(text) from public, anon, authenticated;
grant execute on function public.myryra_billing_activate_payment(text, text, date) to service_role;
grant execute on function public.myryra_billing_mark_canceled(text) to service_role;
