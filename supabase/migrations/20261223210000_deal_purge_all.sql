-- MYRYRA — Tá combinado: no prazo, o convite some junto com as respostas.
-- Antes só as respostas eram apagadas; nome de quem criou, título, local e recado ficavam até a conta ser excluída.
-- Agora o combinado inteiro é apagado: 7 dias depois do evento, 30 dias depois da última data, ou logo após ser cancelado.

-- "Quem criou outro" (meta do Painel do dono) olhava os combinados antigos. Guarda só que a conta já criou um: sem data,
-- título, convidado ou quantidade. Some com a conta.
create table if not exists public.myryra_deal_makers (
  owner_id uuid primary key references auth.users(id) on delete cascade
);
alter table public.myryra_deal_makers enable row level security;
revoke all on public.myryra_deal_makers from public, anon, authenticated;
insert into public.myryra_deal_makers (owner_id) select distinct owner_id from public.myryra_deals on conflict do nothing;

create or replace function public.myryra_deal_count_trigger()
returns trigger
language plpgsql security definer set search_path to ''
as $function$
begin
  begin
    if tg_table_name = 'myryra_deal_replies' then
      perform public.myryra_deal_count('reply');
    elsif tg_op = 'INSERT' then
      perform public.myryra_deal_count('created');
      insert into public.myryra_deal_makers (owner_id) values (new.owner_id) on conflict do nothing;
      if not found then perform public.myryra_deal_count('again'); end if;
    elsif new.status = 'closed' and old.status is distinct from 'closed' then
      perform public.myryra_deal_count('closed');
    end if;
  exception when others then null;
  end;
  return null;
end;
$function$;
revoke execute on function public.myryra_deal_count_trigger() from public, anon, authenticated;

-- Same name and schedule as before (every 5 minutes); answers go with the deal (on delete cascade).
create or replace function public.myryra_deal_purge()
returns integer
language sql security definer set search_path to ''
as $function$
  with gone as (delete from public.myryra_deals d where d.expires_at < now() or d.status = 'canceled' returning 1)
  select count(*)::integer from gone;
$function$;
revoke execute on function public.myryra_deal_purge() from public, anon, authenticated;
grant execute on function public.myryra_deal_purge() to service_role;
