-- Asaas production IDs contain underscores (e.g. pay_0_abc123); sandbox IDs did not.
-- Widen format checks (still prefix-anchored, limited charset) so paid plans activate in production.
alter table public.billing_payment_activations drop constraint if exists billing_payment_activations_payment_id_check;
alter table public.billing_payment_activations add constraint billing_payment_activations_payment_id_check
  check (payment_id ~ '^pay_[A-Za-z0-9_-]{1,96}$');
alter table public.asaas_customer_links drop constraint if exists asaas_customer_id_format;
alter table public.asaas_customer_links add constraint asaas_customer_id_format
  check (asaas_customer_id ~ '^cus_[A-Za-z0-9_-]{1,96}$');
alter table public.asaas_subscription_links drop constraint if exists asaas_subscription_id_format;
alter table public.asaas_subscription_links add constraint asaas_subscription_id_format
  check (asaas_subscription_id ~ '^sub_[A-Za-z0-9_-]{1,96}$');

create or replace function public.myryra_billing_activate_payment(p_payment_id text, p_subscription_id text, p_due_date date)
 returns timestamp with time zone
 language plpgsql
 security definer
 set search_path to ''
as $function$
declare
  v_link public.asaas_subscription_links%rowtype;
  v_end timestamptz;
  v_existing timestamptz;
begin
  if p_payment_id !~ '^pay_[A-Za-z0-9_-]{1,96}$' or p_subscription_id !~ '^sub_[A-Za-z0-9_-]{1,96}$' or p_due_date is null then
    raise exception 'Invalid activation input' using errcode = '22023';
  end if;
  select period_end into v_existing from public.billing_payment_activations where payment_id = p_payment_id;
  if found then return v_existing; end if;
  select * into v_link from public.asaas_subscription_links where asaas_subscription_id = p_subscription_id for update;
  if not found then raise exception 'Unknown subscription' using errcode = 'P0002'; end if;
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
