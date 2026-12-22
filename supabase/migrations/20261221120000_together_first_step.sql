-- MYRYRA — "Primeiro passo juntos".
-- A pessoa conta um desejo que vive adiando; a MIKA propõe um primeiro passo que cabe na semana;
-- a pessoa convida alguém (pelo WhatsApp) para acompanhar esse passo. Quem recebe participa pelo
-- link, SEM conta: aceita, deixa uma mensagem curta ou combina um momento. A pessoa escolhe
-- exatamente o que compartilhar: o objetivo (frase curta) e a data podem ser escondidos; o desabafo
-- original (wish) nunca sai da conta dela.
-- Quando o passo é concluído, o link mostra a celebração para os dois.
-- Respostas sem conta entram só pelo servidor (service_role), com limites e sem links no texto.

create table if not exists public.myryra_together_steps (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  token text not null unique,
  from_name text not null,
  supporter_name text not null,
  wish text not null,
  goal text not null,
  step text not null,
  due_on date not null,
  share_goal boolean not null default true,
  share_date boolean not null default true,
  invite_message text not null,
  status text not null default 'open',
  accepted_at timestamptz,
  done_at timestamptz,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '30 days',
  constraint together_token check (token ~ '^[0-9a-f]{32}$'),
  constraint together_from_len check (char_length(btrim(from_name)) between 1 and 40),
  constraint together_supporter_len check (char_length(btrim(supporter_name)) between 1 and 40),
  constraint together_wish_len check (char_length(btrim(wish)) between 3 and 300),
  constraint together_goal_len check (char_length(btrim(goal)) between 3 and 80),
  constraint together_step_len check (char_length(btrim(step)) between 3 and 160),
  constraint together_message_len check (char_length(invite_message) between 1 and 500),
  constraint together_status check (status in ('open', 'done', 'canceled'))
);
create index if not exists together_steps_owner_idx on public.myryra_together_steps (owner_id, created_at desc);

create table if not exists public.myryra_together_replies (
  id bigint generated always as identity primary key,
  step_id uuid not null references public.myryra_together_steps(id) on delete cascade,
  kind text not null,
  author_name text,
  body text,
  meet_at timestamptz,
  hidden boolean not null default false,
  created_at timestamptz not null default now(),
  constraint together_reply_kind check (kind in ('accept', 'message', 'meet')),
  constraint together_reply_name_len check (author_name is null or char_length(btrim(author_name)) between 1 and 40),
  constraint together_reply_body_len check (body is null or char_length(btrim(body)) between 1 and 280),
  constraint together_reply_meet check ((kind = 'meet') = (meet_at is not null))
);
create index if not exists together_replies_step_idx on public.myryra_together_replies (step_id, created_at);

alter table public.myryra_together_steps enable row level security;
alter table public.myryra_together_replies enable row level security;
revoke all on public.myryra_together_steps, public.myryra_together_replies from anon, authenticated;

-- The owner reads their own steps and the replies to them. Everything else goes through the server.
drop policy if exists together_steps_owner_read on public.myryra_together_steps;
create policy together_steps_owner_read on public.myryra_together_steps for select to authenticated using ((select auth.uid()) = owner_id);
drop policy if exists together_replies_owner_read on public.myryra_together_replies;
create policy together_replies_owner_read on public.myryra_together_replies for select to authenticated
  using (exists (select 1 from public.myryra_together_steps s where s.id = step_id and s.owner_id = (select auth.uid())));
grant select on public.myryra_together_steps, public.myryra_together_replies to authenticated;

-- A reply from the link (no account). Called only by the server with the service role.
-- Limits: open and not expired; at most 30 replies per step and 5 per minute; one acceptance.
create or replace function public.myryra_together_reply(p_token text, p_kind text, p_name text, p_body text, p_meet_at timestamptz)
returns text
language plpgsql security definer set search_path to ''
as $function$
declare v_step public.myryra_together_steps%rowtype; v_name text := nullif(btrim(coalesce(p_name, '')), ''); v_body text := nullif(btrim(coalesce(p_body, '')), '');
begin
  if p_token !~ '^[0-9a-f]{32}$' or p_kind not in ('accept', 'message', 'meet') then raise exception 'Invalid input' using errcode = '22023'; end if;
  select * into v_step from public.myryra_together_steps where token = p_token for update;
  if not found or v_step.status = 'canceled' or v_step.expires_at < now() then raise exception 'Not found' using errcode = 'P0002'; end if;
  if v_step.status = 'done' then raise exception 'Already done' using errcode = '23514'; end if;
  if (v_name is not null and char_length(v_name) > 40) or (v_body is not null and char_length(v_body) > 280) then raise exception 'Too long' using errcode = '22023'; end if;
  if p_kind = 'message' and v_body is null then raise exception 'Empty message' using errcode = '22023'; end if;
  if p_kind = 'meet' and (p_meet_at is null or p_meet_at < now() - interval '1 hour' or p_meet_at > now() + interval '60 days') then raise exception 'Invalid moment' using errcode = '22023'; end if;
  if (select count(*) from public.myryra_together_replies r where r.step_id = v_step.id) >= 30
     or (select count(*) from public.myryra_together_replies r where r.step_id = v_step.id and r.created_at > now() - interval '1 minute') >= 5 then
    raise exception 'Too many replies' using errcode = '53400';
  end if;
  if p_kind = 'accept' then
    if v_step.accepted_at is not null then return 'already'; end if;
    update public.myryra_together_steps set accepted_at = now() where id = v_step.id;
  end if;
  insert into public.myryra_together_replies (step_id, kind, author_name, body, meet_at)
  values (v_step.id, p_kind, v_name, v_body, case when p_kind = 'meet' then p_meet_at end);
  return 'ok';
end;
$function$;
revoke execute on function public.myryra_together_reply(text, text, text, text, timestamptz) from public, anon, authenticated;
grant execute on function public.myryra_together_reply(text, text, text, text, timestamptz) to service_role;

-- Owner actions (signed in): mark done (celebration stays visible on the link for 14 more days),
-- cancel, hide a reply.
create or replace function public.myryra_together_owner(p_step uuid, p_action text, p_reply bigint)
returns text
language plpgsql security definer set search_path to ''
as $function$
declare v_user uuid := (select auth.uid()); v_step public.myryra_together_steps%rowtype;
begin
  if v_user is null then raise exception 'Authentication required' using errcode = '28000'; end if;
  select * into v_step from public.myryra_together_steps where id = p_step and owner_id = v_user for update;
  if not found then raise exception 'Not found' using errcode = 'P0002'; end if;
  if p_action = 'done' then
    if v_step.status = 'open' then
      update public.myryra_together_steps set status = 'done', done_at = now(), expires_at = greatest(expires_at, now() + interval '14 days') where id = p_step;
    end if;
    return 'done';
  elsif p_action = 'cancel' then
    update public.myryra_together_steps set status = 'canceled' where id = p_step and status = 'open';
    return 'canceled';
  elsif p_action = 'hide' then
    update public.myryra_together_replies set hidden = true where id = p_reply and step_id = p_step;
    return 'hidden';
  end if;
  raise exception 'Invalid action' using errcode = '22023';
end;
$function$;
revoke execute on function public.myryra_together_owner(uuid, text, bigint) from public, anon;
grant execute on function public.myryra_together_owner(uuid, text, bigint) to authenticated, service_role;

-- New step (signed in). At most 5 open steps per person.
create or replace function public.myryra_together_create(p_from text, p_supporter text, p_wish text, p_goal text, p_step text, p_due date, p_share_goal boolean, p_share_date boolean, p_message text)
returns text
language plpgsql security definer set search_path to ''
as $function$
declare v_user uuid := (select auth.uid()); v_token text := encode(extensions.gen_random_bytes(16), 'hex');
begin
  if v_user is null then raise exception 'Authentication required' using errcode = '28000'; end if;
  if p_due is null or p_due < (now() at time zone 'America/Sao_Paulo')::date or p_due > (now() at time zone 'America/Sao_Paulo')::date + 30 then
    raise exception 'Invalid date' using errcode = '22023';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(v_user::text, 9411));
  if (select count(*) from public.myryra_together_steps s where s.owner_id = v_user and s.status = 'open' and s.expires_at > now()) >= 5 then
    raise exception 'Too many open steps' using errcode = '23514';
  end if;
  insert into public.myryra_together_steps (owner_id, token, from_name, supporter_name, wish, goal, step, due_on, share_goal, share_date, invite_message)
  values (v_user, v_token, btrim(p_from), btrim(p_supporter), btrim(p_wish), btrim(p_goal), btrim(p_step), p_due, coalesce(p_share_goal, true), coalesce(p_share_date, true), p_message);
  return v_token;
end;
$function$;
revoke execute on function public.myryra_together_create(text, text, text, text, text, date, boolean, boolean, text) from public, anon;
grant execute on function public.myryra_together_create(text, text, text, text, text, date, boolean, boolean, text) to authenticated, service_role;
