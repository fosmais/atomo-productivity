-- International payments (USD) through Paddle Billing, alongside Asaas (BRL).
alter table public.billing_subscriptions drop constraint if exists billing_subscriptions_provider_check;
alter table public.billing_subscriptions add constraint billing_subscriptions_provider_check
  check (provider = any (array['mercado_pago','stripe','asaas','referral','paddle']));
alter table public.billing_webhook_events drop constraint if exists billing_webhook_events_provider_check;
alter table public.billing_webhook_events add constraint billing_webhook_events_provider_check
  check (provider = any (array['mercado_pago','stripe','asaas','paddle']));
