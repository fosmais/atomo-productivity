-- MYRYRA — HML regression: billing activation. Homologation only (synthetic Asaas ids).
create temporary table if not exists bill_results (id serial, test text, actual text, pass boolean);
truncate bill_results;

do $$
declare
  u uuid := 'aaaaaaaa-0000-4000-8000-00000000a071';
  y uuid := 'bbbbbbbb-0000-4000-8000-00000000b072';
  e1 timestamptz; e2 timestamptz; err text; r record;
begin
  insert into auth.users (id, aud, role, email, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
  values (u,'authenticated','authenticated','hml-bill-u@example.invalid','{}','{}',now(),now()),
         (y,'authenticated','authenticated','hml-bill-y@example.invalid','{}','{}',now(),now())
  on conflict (id) do nothing;
  insert into public.asaas_customer_links(user_id, asaas_customer_id) values (u,'cus_hmltestU071'),(y,'cus_hmltestY072') on conflict do nothing;
  insert into public.asaas_subscription_links(asaas_subscription_id, user_id, asaas_customer_id, plan_id, cycle)
  values ('sub_hmltestM071', u, 'cus_hmltestU071', 'pro', 'MONTHLY'), ('sub_hmltestY072', y, 'cus_hmltestY072', 'premium', 'YEARLY') on conflict do nothing;

  set local role service_role;
  e1 := public.myryra_billing_activate_payment('pay_hmltest071a', 'sub_hmltestM071', date '2026-12-06');
  e2 := public.myryra_billing_activate_payment('pay_hmltest071a', 'sub_hmltestM071', date '2026-12-06');
  reset role;
  select * into r from public.billing_subscriptions where user_id = u;
  insert into bill_results(test, actual, pass) values ('B1 monthly payment activates Pro until next due + grace', format('%s %s %s', r.plan_id, r.status, r.current_period_end::date), r.plan_id='pro' and r.status='active' and r.current_period_end::date = date '2027-01-09');
  insert into bill_results(test, actual, pass) values ('B2 same payment twice does not extend', format('%s = %s', e1, e2), e1 = e2 and (select count(*) from public.billing_payment_activations where payment_id='pay_hmltest071a') = 1);

  set local role service_role;
  perform public.myryra_billing_activate_payment('pay_hmltest071b', 'sub_hmltestM071', date '2027-01-06');
  reset role;
  select * into r from public.billing_subscriptions where user_id = u;
  insert into bill_results(test, actual, pass) values ('B3 next month payment extends period', r.current_period_end::date::text, r.current_period_end::date = date '2027-02-09');

  set local role service_role;
  perform public.myryra_billing_activate_payment('pay_hmltest072a', 'sub_hmltestY072', date '2026-12-06');
  reset role;
  select * into r from public.billing_subscriptions where user_id = y;
  insert into bill_results(test, actual, pass) values ('B4 yearly payment gives one year of Premium', format('%s %s', r.plan_id, r.current_period_end::date), r.plan_id='premium' and r.current_period_end::date = date '2027-12-09');

  set local role service_role;
  perform public.myryra_billing_mark_canceled('sub_hmltestM071');
  reset role;
  select * into r from public.billing_subscriptions where user_id = u;
  insert into bill_results(test, actual, pass) values ('B5 cancel keeps access until period end', format('%s cancel_at_end=%s %s', r.status, r.cancel_at_period_end, r.current_period_end::date), r.status='active' and r.cancel_at_period_end and r.current_period_end::date = date '2027-02-09');

  err := null;
  begin set local role authenticated; perform public.myryra_billing_activate_payment('pay_hmltestX', 'sub_hmltestM071', current_date);
  exception when others then err := sqlstate; end; reset role;
  insert into bill_results(test, actual, pass) values ('B6 users cannot activate payments', coalesce(err,'NO ERROR'), err = '42501');

  err := null;
  begin set local role anon; perform public.myryra_billing_mark_canceled('sub_hmltestM071');
  exception when others then err := sqlstate; end; reset role;
  insert into bill_results(test, actual, pass) values ('B7 anon cannot cancel', coalesce(err,'NO ERROR'), err = '42501');

  err := null;
  begin set local role service_role; perform public.myryra_billing_activate_payment('pay_hmltestZ', 'sub_naoexiste', current_date);
  exception when others then err := sqlstate; end; reset role;
  insert into bill_results(test, actual, pass) values ('B8 unknown subscription refused', coalesce(err,'NO ERROR'), err = 'P0002');

  err := null;
  begin set local role authenticated; perform 1 from public.billing_payment_activations; exception when others then err := sqlstate; end; reset role;
  insert into bill_results(test, actual, pass) values ('B9 users cannot read activations table', coalesce(err,'NO ERROR'), err = '42501');

  delete from public.billing_subscriptions where user_id in (u, y);
  delete from public.billing_payment_activations where user_id in (u, y);
  delete from public.asaas_subscription_links where user_id in (u, y);
  delete from public.asaas_customer_links where user_id in (u, y);
  delete from auth.users where id in (u, y);
end $$;

select id, test, actual, pass from bill_results order by id;
