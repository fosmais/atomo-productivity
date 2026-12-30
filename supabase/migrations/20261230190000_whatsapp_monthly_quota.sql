-- MIKA no WhatsApp: respostas enviadas por mês. A Meta dá 1.000 por mês; sem forma de pagamento, o que passa disso não é entregue.
-- Só o total por mês fica guardado. Quem já recebeu o aviso de limite fica anotado até o mês virar.
create table if not exists public.myryra_whatsapp_usage (
  month date primary key,
  sent integer not null default 0 check (sent >= 0)
);
create table if not exists public.myryra_whatsapp_limit_notices (
  month date not null,
  wa_id text not null check (wa_id ~ '^[0-9]{8,15}$'),
  primary key (month, wa_id)
);
alter table public.myryra_whatsapp_usage enable row level security;
alter table public.myryra_whatsapp_limit_notices enable row level security;
revoke all on public.myryra_whatsapp_usage, public.myryra_whatsapp_limit_notices from public, anon, authenticated;
grant select on public.myryra_whatsapp_usage to service_role;

-- Starting point: roughly one reply per message received this month.
insert into public.myryra_whatsapp_usage (month, sent)
select date_trunc('month', now() at time zone 'America/Sao_Paulo')::date, count(*)
from public.myryra_whatsapp_messages
where created_at at time zone 'America/Sao_Paulo' >= date_trunc('month', now() at time zone 'America/Sao_Paulo')
on conflict (month) do nothing;

-- One more reply delivered to Meta; returns the month's total (each total is returned once, so alerts go out once).
create or replace function public.myryra_whatsapp_count_sent()
returns integer
language sql security definer set search_path to ''
as $function$
  insert into public.myryra_whatsapp_usage as u (month, sent)
  values (date_trunc('month', now() at time zone 'America/Sao_Paulo')::date, 1)
  on conflict (month) do update set sent = u.sent + 1
  returning u.sent;
$function$;

-- Before answering: 'open' (below the limit), 'notice' (tell this person once this month) or 'closed'.
create or replace function public.myryra_whatsapp_gate(p_wa_id text, p_limit integer, p_reserve integer)
returns text
language plpgsql security definer set search_path to ''
as $function$
declare
  v_month date := date_trunc('month', now() at time zone 'America/Sao_Paulo')::date;
  v_sent integer;
begin
  select u.sent into v_sent from public.myryra_whatsapp_usage u where u.month = v_month;
  if coalesce(v_sent, 0) < p_limit then return 'open'; end if;
  if v_sent >= p_limit + p_reserve then return 'closed'; end if;
  delete from public.myryra_whatsapp_limit_notices n where n.month < v_month;
  insert into public.myryra_whatsapp_limit_notices (month, wa_id) values (v_month, p_wa_id) on conflict do nothing;
  return case when found then 'notice' else 'closed' end;
end;
$function$;
revoke execute on function public.myryra_whatsapp_count_sent() from public, anon, authenticated;
revoke execute on function public.myryra_whatsapp_gate(text, integer, integer) from public, anon, authenticated;
grant execute on function public.myryra_whatsapp_count_sent() to service_role;
grant execute on function public.myryra_whatsapp_gate(text, integer, integer) to service_role;
