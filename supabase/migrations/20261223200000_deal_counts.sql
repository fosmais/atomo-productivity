-- MYRYRA — Tá combinado: contagens por dia para o Painel do dono.
-- Só números: nenhum nome, conta, aparelho ou combinado fica registrado aqui. Os combinados são apagados depois de
-- passarem, então sem isto não haveria como saber o que aconteceu.
create table if not exists public.myryra_deal_counts (
  day date not null,
  step text not null check (step in ('open', 'draft', 'created', 'again', 'guest_open', 'reply', 'closed')),
  n integer not null default 0 check (n >= 0),
  primary key (day, step)
);
alter table public.myryra_deal_counts enable row level security;
revoke all on public.myryra_deal_counts from public, anon, authenticated;
grant select on public.myryra_deal_counts to service_role;

create or replace function public.myryra_deal_count(p_step text)
returns void
language sql security definer set search_path to ''
as $function$
  insert into public.myryra_deal_counts as c (day, step, n) values ((now() at time zone 'America/Sao_Paulo')::date, p_step, 1)
  on conflict (day, step) do update set n = c.n + 1;
$function$;
revoke execute on function public.myryra_deal_count(text) from public, anon, authenticated;
grant execute on function public.myryra_deal_count(text) to service_role;

-- Counting never stops the person: any failure here is ignored.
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
      if exists (select 1 from public.myryra_deals d where d.owner_id = new.owner_id and d.id <> new.id) then perform public.myryra_deal_count('again'); end if;
    elsif new.status = 'closed' and old.status is distinct from 'closed' then
      perform public.myryra_deal_count('closed');
    end if;
  exception when others then null;
  end;
  return null;
end;
$function$;
revoke execute on function public.myryra_deal_count_trigger() from public, anon, authenticated;

drop trigger if exists myryra_deals_count on public.myryra_deals;
create trigger myryra_deals_count after insert or update of status on public.myryra_deals for each row execute function public.myryra_deal_count_trigger();
drop trigger if exists myryra_deal_replies_count on public.myryra_deal_replies;
create trigger myryra_deal_replies_count after insert on public.myryra_deal_replies for each row execute function public.myryra_deal_count_trigger();
