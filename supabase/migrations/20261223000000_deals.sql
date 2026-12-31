-- MYRYRA — "Tá combinado": um "vamos marcar" que vira data fechada.
-- Quem cria propõe até 5 datas, o mínimo de pessoas e, se quiser, um valor por pessoa. Cada convidado responde pelo link,
-- SEM conta: quais datas pode, se o valor cabe e com quantas pessoas topa. Essas condições são particulares: nem quem criou
-- consegue ler a tabela de respostas; só o servidor calcula. Quem criou vê os nomes, o que cada um leva e a melhor data.
-- As respostas são apagadas 7 dias depois do evento, ou 30 dias depois da última data se nada fechar.

create table if not exists public.myryra_deals (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  token text not null unique,
  from_name text not null,
  title text not null,
  place text,
  note text,
  options timestamptz[] not null,
  min_people smallint not null,
  cost_cents integer,
  reply_by date not null,
  status text not null default 'open',
  chosen smallint,
  version integer not null default 0,
  final_people smallint,
  closed_at timestamptz,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  constraint deal_token check (token ~ '^[0-9a-f]{32}$'),
  constraint deal_from_len check (char_length(btrim(from_name)) between 1 and 40),
  constraint deal_title_len check (char_length(btrim(title)) between 3 and 80),
  constraint deal_place_len check (place is null or char_length(place) between 1 and 80),
  constraint deal_note_len check (note is null or char_length(note) between 1 and 280),
  constraint deal_options check (cardinality(options) between 1 and 5),
  constraint deal_min check (min_people between 2 and 20),
  constraint deal_cost check (cost_cents is null or cost_cents between 1 and 10000000),
  constraint deal_status check (status in ('open', 'closed', 'canceled')),
  constraint deal_chosen check ((status = 'closed') = (chosen is not null) and (chosen is null or chosen between 1 and cardinality(options)))
);
create index if not exists deals_owner_idx on public.myryra_deals (owner_id, created_at desc);

create table if not exists public.myryra_deal_replies (
  id uuid primary key default gen_random_uuid(),
  deal_id uuid not null references public.myryra_deals(id) on delete cascade,
  secret text not null unique,
  name text not null,
  choices smallint[] not null,
  cost_ok boolean not null,
  min_people smallint,
  brings text,
  included boolean not null default false,
  created_at timestamptz not null default now(),
  constraint deal_reply_secret check (secret ~ '^[0-9a-f]{32}$'),
  constraint deal_reply_name_len check (char_length(btrim(name)) between 1 and 40),
  constraint deal_reply_min check (min_people is null or min_people between 2 and 20),
  constraint deal_reply_brings_len check (brings is null or char_length(brings) between 1 and 60)
);
create unique index if not exists deal_replies_name_idx on public.myryra_deal_replies (deal_id, lower(btrim(name)));

alter table public.myryra_deals enable row level security;
alter table public.myryra_deal_replies enable row level security;
revoke all on public.myryra_deals, public.myryra_deal_replies from anon, authenticated;
drop policy if exists deals_owner_read on public.myryra_deals;
create policy deals_owner_read on public.myryra_deals for select to authenticated using ((select auth.uid()) = owner_id);
grant select on public.myryra_deals to authenticated;
-- No policy and no grant to people on replies: private conditions are read by the server only.
grant select on public.myryra_deals, public.myryra_deal_replies to service_role;

-- New deal (signed in). At most 5 open at a time.
create or replace function public.myryra_deal_create(p_from text, p_title text, p_place text, p_note text, p_options timestamptz[], p_min integer, p_cost integer, p_reply_by date)
returns text
language plpgsql security definer set search_path to ''
as $function$
declare v_user uuid := (select auth.uid()); v_token text := encode(extensions.gen_random_bytes(16), 'hex'); v_options timestamptz[]; v_today date := (now() at time zone 'America/Sao_Paulo')::date;
begin
  if v_user is null then raise exception 'Authentication required' using errcode = '28000'; end if;
  select array_agg(distinct o order by o) into v_options from unnest(p_options) o where o is not null;
  if v_options is null or cardinality(v_options) > 5 or v_options[1] <= now() or v_options[cardinality(v_options)] > now() + interval '1 year' then raise exception 'Invalid dates' using errcode = '22023'; end if;
  if p_reply_by is null or p_reply_by < v_today or p_reply_by > (v_options[cardinality(v_options)] at time zone 'America/Sao_Paulo')::date then raise exception 'Invalid deadline' using errcode = '22023'; end if;
  perform pg_advisory_xact_lock(hashtextextended(v_user::text, 9511));
  if (select count(*) from public.myryra_deals d where d.owner_id = v_user and d.status = 'open' and d.expires_at > now()) >= 5 then raise exception 'Too many open deals' using errcode = '23514'; end if;
  insert into public.myryra_deals (owner_id, token, from_name, title, place, note, options, min_people, cost_cents, reply_by, expires_at)
  values (v_user, v_token, btrim(p_from), btrim(p_title), nullif(btrim(coalesce(p_place, '')), ''), nullif(btrim(coalesce(p_note, '')), ''), v_options, p_min, p_cost, p_reply_by, v_options[cardinality(v_options)] + interval '30 days');
  return v_token;
end;
$function$;

-- Reply from the link (server only). Without p_secret it is a new person; with it, the same person changes the answer.
-- While open: any dates (none = "não posso"). After closing: only joining the chosen date.
create or replace function public.myryra_deal_reply(p_token text, p_secret text, p_name text, p_choices smallint[], p_cost_ok boolean, p_min integer, p_brings text)
returns text
language plpgsql security definer set search_path to ''
as $function$
declare v_d public.myryra_deals%rowtype; v_id uuid; v_was boolean; v_secret text := p_secret; v_choices smallint[]; v_in integer;
begin
  select * into v_d from public.myryra_deals where token = p_token for update;
  if not found or v_d.status = 'canceled' or v_d.expires_at < now() then raise exception 'Not found' using errcode = 'P0002'; end if;
  select coalesce(array_agg(distinct c order by c), '{}') into v_choices from unnest(p_choices) c;
  if exists (select 1 from unnest(v_choices) c where c is null or c not between 1 and cardinality(v_d.options)) then raise exception 'Invalid choice' using errcode = '22023'; end if;
  if v_secret is not null then
    select id, included into v_id, v_was from public.myryra_deal_replies where secret = v_secret and deal_id = v_d.id;
    if v_id is null then raise exception 'Reply not found' using errcode = 'P0002'; end if;
  end if;
  if v_d.status = 'closed' then
    if v_d.options[v_d.chosen] < now() or not (v_d.chosen = any (v_choices)) or (v_d.cost_cents is not null and p_cost_ok is not true) then raise exception 'Already closed' using errcode = '55000'; end if;
    select 1 + count(*) into v_in from public.myryra_deal_replies r where r.deal_id = v_d.id and r.included and r.id is distinct from v_id;
    if p_min is not null and p_min > v_in + 1 then raise exception 'Already closed' using errcode = '55000'; end if;
  end if;
  if v_id is null then
    if (select count(*) from public.myryra_deal_replies r where r.deal_id = v_d.id) >= 19 then raise exception 'Full' using errcode = '54000'; end if;
    if (select count(*) from public.myryra_deal_replies r where r.deal_id = v_d.id and r.created_at > now() - interval '1 minute') >= 10 then raise exception 'Too fast' using errcode = '53400'; end if;
    v_secret := encode(extensions.gen_random_bytes(16), 'hex');
    insert into public.myryra_deal_replies (deal_id, secret, name, choices, cost_ok, min_people, brings, included)
    values (v_d.id, v_secret, btrim(p_name), v_choices, coalesce(p_cost_ok, true), p_min, nullif(btrim(coalesce(p_brings, '')), ''), v_d.status = 'closed');
  else
    update public.myryra_deal_replies set name = btrim(p_name), choices = v_choices, cost_ok = coalesce(p_cost_ok, true), min_people = p_min, brings = nullif(btrim(coalesce(p_brings, '')), ''), included = v_d.status = 'closed'
    where id = v_id;
  end if;
  update public.myryra_deals set version = version + 1,
    final_people = case when v_d.status = 'closed' then (select 1 + count(*) from public.myryra_deal_replies r where r.deal_id = v_d.id and r.included) end where id = v_d.id;
  return v_secret;
end;
$function$;

-- The person deletes their own answer (also "não posso mais ir" after closing).
create or replace function public.myryra_deal_leave(p_token text, p_secret text)
returns boolean
language plpgsql security definer set search_path to ''
as $function$
declare v_d public.myryra_deals%rowtype; v_was boolean;
begin
  select * into v_d from public.myryra_deals where token = p_token for update;
  if not found then raise exception 'Not found' using errcode = 'P0002'; end if;
  delete from public.myryra_deal_replies where secret = p_secret and deal_id = v_d.id returning included into v_was;
  if v_was is null then raise exception 'Reply not found' using errcode = 'P0002'; end if;
  update public.myryra_deals set version = version + 1,
    final_people = case when v_d.status = 'closed' then (select 1 + count(*) from public.myryra_deal_replies r where r.deal_id = v_d.id and r.included) end where id = v_d.id;
  return v_was;
end;
$function$;

-- Close with the combination the server calculated. p_version guards against an answer that arrived meanwhile.
create or replace function public.myryra_deal_close(p_deal uuid, p_owner uuid, p_version integer, p_option integer, p_included uuid[])
returns integer
language plpgsql security definer set search_path to ''
as $function$
declare v_d public.myryra_deals%rowtype; v_n integer;
begin
  select * into v_d from public.myryra_deals where id = p_deal and owner_id = p_owner for update;
  if not found or v_d.status <> 'open' or v_d.expires_at < now() then raise exception 'Not found' using errcode = 'P0002'; end if;
  if v_d.version <> p_version then raise exception 'Changed' using errcode = '40001'; end if;
  if p_option is null or p_option not between 1 and cardinality(v_d.options) or v_d.options[p_option] <= now() then raise exception 'Invalid option' using errcode = '22023'; end if;
  update public.myryra_deal_replies set included = id = any (p_included) where deal_id = p_deal;
  select 1 + count(*) into v_n from public.myryra_deal_replies where deal_id = p_deal and included;
  if v_n < v_d.min_people then raise exception 'Below minimum' using errcode = '22023'; end if;
  update public.myryra_deals set status = 'closed', chosen = p_option, closed_at = now(), final_people = v_n, version = version + 1, expires_at = v_d.options[p_option] + interval '7 days' where id = p_deal;
  return v_n;
end;
$function$;

-- Owner (signed in): cancel, reopen (when too many people dropped out), remove an answer.
create or replace function public.myryra_deal_owner(p_deal uuid, p_action text, p_reply uuid)
returns text
language plpgsql security definer set search_path to ''
as $function$
declare v_user uuid := (select auth.uid()); v_d public.myryra_deals%rowtype;
begin
  if v_user is null then raise exception 'Authentication required' using errcode = '28000'; end if;
  select * into v_d from public.myryra_deals where id = p_deal and owner_id = v_user for update;
  if not found or v_d.status = 'canceled' then raise exception 'Not found' using errcode = 'P0002'; end if;
  if p_action = 'cancel' then
    update public.myryra_deals set status = 'canceled', chosen = null where id = p_deal;
    delete from public.myryra_deal_replies where deal_id = p_deal;
  elsif p_action = 'reopen' and v_d.status = 'closed' then
    if v_d.options[cardinality(v_d.options)] <= now() then raise exception 'Too late' using errcode = '55000'; end if;
    update public.myryra_deal_replies set included = false where deal_id = p_deal;
    update public.myryra_deals set status = 'open', chosen = null, closed_at = null, final_people = null, version = version + 1, expires_at = v_d.options[cardinality(v_d.options)] + interval '30 days' where id = p_deal;
  elsif p_action = 'remove' and p_reply is not null then
    delete from public.myryra_deal_replies where id = p_reply and deal_id = p_deal;
    update public.myryra_deals set version = version + 1,
      final_people = case when v_d.status = 'closed' then (select 1 + count(*) from public.myryra_deal_replies r where r.deal_id = p_deal and r.included) end where id = p_deal;
  else
    raise exception 'Invalid action' using errcode = '22023';
  end if;
  return p_action;
end;
$function$;

-- Daily cleanup promised to guests: answers of expired deals are deleted (the deal keeps only counts).
create or replace function public.myryra_deal_purge()
returns integer
language sql security definer set search_path to ''
as $function$
  with gone as (delete from public.myryra_deal_replies r using public.myryra_deals d where d.id = r.deal_id and d.expires_at < now() returning 1)
  select count(*)::integer from gone;
$function$;

revoke execute on function public.myryra_deal_create(text, text, text, text, timestamptz[], integer, integer, date), public.myryra_deal_owner(uuid, text, uuid) from public, anon;
grant execute on function public.myryra_deal_create(text, text, text, text, timestamptz[], integer, integer, date), public.myryra_deal_owner(uuid, text, uuid) to authenticated, service_role;
revoke execute on function public.myryra_deal_reply(text, text, text, smallint[], boolean, integer, text), public.myryra_deal_leave(text, text), public.myryra_deal_close(uuid, uuid, integer, integer, uuid[]), public.myryra_deal_purge() from public, anon, authenticated;
grant execute on function public.myryra_deal_reply(text, text, text, smallint[], boolean, integer, text), public.myryra_deal_leave(text, text), public.myryra_deal_close(uuid, uuid, integer, integer, uuid[]), public.myryra_deal_purge() to service_role;
