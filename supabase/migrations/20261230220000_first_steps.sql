-- Primeiro resultado no mesmo dia: "o que você não pode esquecer esta semana?".
-- Cada passo é um compromisso de verdade na agenda (events); aqui fica só o que o lembrete precisa saber.
-- O horário e o título valem os da agenda: mudou lá, o lembrete acompanha; apagou lá, não avisa.
create table if not exists public.myryra_steps (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  event_id uuid not null unique references public.events(id) on delete cascade,
  email boolean not null default false,
  status text not null default 'pending' check (status in ('pending', 'done')),
  notified_for timestamptz,           -- horário para o qual o aviso já saiu (um aviso por horário)
  reached_at timestamptz,             -- primeiro aviso que chegou por algum canal
  done_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists myryra_steps_owner on public.myryra_steps (owner_id, created_at desc);
create index if not exists myryra_steps_pending on public.myryra_steps (event_id) where status = 'pending';
alter table public.myryra_steps enable row level security;
drop policy if exists steps_owner_select on public.myryra_steps;
create policy steps_owner_select on public.myryra_steps for select to authenticated using (owner_id = (select auth.uid()));
revoke all on public.myryra_steps from public, anon, authenticated;
grant select on public.myryra_steps to authenticated, service_role;

-- Saves the event and the step together. Called by the server after checking the session (and MFA).
create or replace function public.myryra_step_create(p_owner uuid, p_title text, p_at timestamptz, p_email boolean)
returns uuid
language plpgsql security definer set search_path to ''
as $function$
declare v_title text := btrim(regexp_replace(coalesce(p_title, ''), '\s+', ' ', 'g')); v_event uuid; v_step uuid;
begin
  if char_length(v_title) not between 2 and 120 then raise exception 'INVALID_TITLE'; end if;
  if p_at is null or p_at < now() - interval '5 minutes' or p_at > now() + interval '366 days' then raise exception 'INVALID_TIME'; end if;
  perform pg_advisory_xact_lock(hashtextextended('steps:' || p_owner::text, 0));
  if (select count(*) from public.myryra_steps s where s.owner_id = p_owner and s.created_at > now() - interval '1 day') >= 20 then raise exception 'DAILY_LIMIT'; end if;
  insert into public.events (user_id, title, starts_at, ends_at, event_type, blocks_time, category)
  values (p_owner, v_title, p_at, p_at + interval '30 minutes', 'appointment', false, 'personal') returning id into v_event;
  insert into public.myryra_steps (owner_id, event_id, email) values (p_owner, v_event, coalesce(p_email, false)) returning id into v_step;
  return v_step;
end;
$function$;

-- "Já fiz", "Desfazer", "Em 1 hora", "Amanhã" (same time, São Paulo) and "não quero por e-mail".
create or replace function public.myryra_step_act(p_id uuid, p_action text)
returns table (title text, starts_at timestamptz, status text)
language plpgsql security definer set search_path to ''
as $function$
declare v_step public.myryra_steps; v_at timestamptz; v_new timestamptz;
begin
  select s.* into v_step from public.myryra_steps s join public.events e on e.id = s.event_id and e.deleted_at is null where s.id = p_id for update of s;
  if not found then return; end if;
  select e.starts_at into v_at from public.events e where e.id = v_step.event_id;
  if p_action = 'done' then
    update public.myryra_steps s set status = 'done', done_at = coalesce(s.done_at, now()) where s.id = p_id;
  elsif p_action = 'undo' then
    update public.myryra_steps s set status = 'pending', done_at = null where s.id = p_id;
  elsif p_action = 'email_off' then
    update public.myryra_steps s set email = false where s.owner_id = v_step.owner_id and s.email;
  elsif p_action in ('hour', 'tomorrow') then
    if v_step.status <> 'pending' then raise exception 'ALREADY_DONE'; end if;
    v_new := case p_action when 'hour' then date_trunc('minute', now()) + interval '1 hour'
      else ((now() at time zone 'America/Sao_Paulo')::date + 1 + (v_at at time zone 'America/Sao_Paulo')::time) at time zone 'America/Sao_Paulo' end;
    update public.events e set starts_at = v_new, ends_at = v_new + (e.ends_at - e.starts_at) where e.id = v_step.event_id;
  else raise exception 'INVALID_ACTION';
  end if;
  return query select e.title, e.starts_at, s.status from public.myryra_steps s join public.events e on e.id = s.event_id where s.id = p_id;
end;
$function$;

-- Due now and not told yet for this time. Marks before returning: two overlapping runs never tell twice.
create or replace function public.myryra_steps_claim_due(p_limit integer default 200)
returns table (id uuid, owner_id uuid, title text, starts_at timestamptz, email boolean)
language sql security definer set search_path to ''
as $function$
  with due as (
    select s.id, e.title, e.starts_at from public.myryra_steps s join public.events e on e.id = s.event_id
    where s.status = 'pending' and e.deleted_at is null and e.starts_at <= now() and e.starts_at > now() - interval '3 hours'
      and s.notified_for is distinct from e.starts_at
    order by e.starts_at limit greatest(1, least(p_limit, 500)) for update of s skip locked
  )
  update public.myryra_steps s set notified_for = due.starts_at from due where s.id = due.id
  returning s.id, s.owner_id, due.title, due.starts_at, s.email;
$function$;

create or replace function public.myryra_step_reached(p_id uuid)
returns void language sql security definer set search_path to ''
as $function$ update public.myryra_steps s set reached_at = coalesce(s.reached_at, now()) where s.id = p_id; $function$;

-- Painel do dono: só contagens. Cadastros do período, quem marcou algo em 24 h, quem recebeu aviso, quem fez.
create or replace function public.myryra_owner_first_day(p_since timestamptz)
returns json language sql stable security definer set search_path to ''
as $function$
  with u as (select a.id, a.created_at from auth.users a where a.created_at >= p_since),
  s as (select u.id, bool_or(st.created_at < u.created_at + interval '24 hours') marked, bool_or(st.reached_at is not null) reached, bool_or(st.status = 'done') done
        from u join public.myryra_steps st on st.owner_id = u.id group by u.id)
  select json_build_object('signups', (select count(*) from u), 'marked', count(*) filter (where marked), 'reached', count(*) filter (where reached), 'done', count(*) filter (where done)) from s;
$function$;

do $grants$
declare f text;
begin
  foreach f in array array['myryra_step_create(uuid,text,timestamptz,boolean)', 'myryra_step_act(uuid,text)', 'myryra_steps_claim_due(integer)', 'myryra_step_reached(uuid)', 'myryra_owner_first_day(timestamptz)'] loop
    execute 'revoke execute on function public.' || f || ' from public, anon, authenticated';
    execute 'grant execute on function public.' || f || ' to service_role';
  end loop;
end
$grants$;
