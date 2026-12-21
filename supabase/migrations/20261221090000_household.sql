-- MYRYRA — Organização compartilhada ("Casa").
-- Uma casa reúne pessoas (família, quem mora junto) para dividir as tarefas do dia a dia,
-- com responsável, prazo, repetição e o histórico de quem fez o quê.
-- Cada pessoa só enxerga as casas de que participa. Convite por link (7 dias), só para quem tem conta.
-- Limites: até 8 pessoas por casa e até 3 casas por pessoa.

create table if not exists public.myryra_households (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  created_at timestamptz not null default now(),
  constraint household_name_len check (char_length(btrim(name)) between 2 and 40)
);

create table if not exists public.myryra_household_members (
  household_id uuid not null references public.myryra_households(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  display_name text not null,
  role text not null default 'member',
  joined_at timestamptz not null default now(),
  primary key (household_id, user_id),
  constraint household_member_role check (role in ('owner', 'member')),
  constraint household_member_name_len check (char_length(btrim(display_name)) between 1 and 40)
);
create index if not exists household_members_user_idx on public.myryra_household_members (user_id);

create table if not exists public.myryra_household_invites (
  token text primary key,
  household_id uuid not null references public.myryra_households(id) on delete cascade,
  created_by uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '7 days',
  used_by uuid references auth.users(id) on delete set null,
  used_at timestamptz,
  constraint household_invite_token check (token ~ '^[0-9a-f]{32}$')
);
create index if not exists household_invites_house_idx on public.myryra_household_invites (household_id);

create table if not exists public.myryra_household_tasks (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.myryra_households(id) on delete cascade,
  title text not null,
  assignee_id uuid references auth.users(id) on delete set null,
  due_on date,
  repeat text not null default 'none',
  status text not null default 'open',
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint household_task_title_len check (char_length(btrim(title)) between 1 and 120),
  constraint household_task_repeat check (repeat in ('none', 'daily', 'weekly')),
  constraint household_task_status check (status in ('open', 'done'))
);
create index if not exists household_tasks_house_idx on public.myryra_household_tasks (household_id, status, due_on);

create table if not exists public.myryra_household_task_log (
  id bigint generated always as identity primary key,
  household_id uuid not null references public.myryra_households(id) on delete cascade,
  task_id uuid references public.myryra_household_tasks(id) on delete set null,
  title text not null,
  user_id uuid references auth.users(id) on delete set null,
  done_at timestamptz not null default now()
);
create index if not exists household_log_house_idx on public.myryra_household_task_log (household_id, done_at desc);

-- Membership check used by the policies (security definer avoids recursive RLS on members).
create or replace function public.myryra_is_household_member(p_household uuid)
returns boolean
language sql stable security definer set search_path to ''
as $function$
  select exists (select 1 from public.myryra_household_members m where m.household_id = p_household and m.user_id = (select auth.uid()));
$function$;
revoke execute on function public.myryra_is_household_member(uuid) from public, anon;
grant execute on function public.myryra_is_household_member(uuid) to authenticated, service_role;

alter table public.myryra_households enable row level security;
alter table public.myryra_household_members enable row level security;
alter table public.myryra_household_invites enable row level security;
alter table public.myryra_household_tasks enable row level security;
alter table public.myryra_household_task_log enable row level security;
revoke all on public.myryra_households, public.myryra_household_members, public.myryra_household_invites,
  public.myryra_household_tasks, public.myryra_household_task_log from anon, authenticated;

-- Members read their houses, people, tasks and history. Invites are only touched through functions.
drop policy if exists households_member_read on public.myryra_households;
create policy households_member_read on public.myryra_households for select to authenticated using (public.myryra_is_household_member(id));
drop policy if exists household_members_member_read on public.myryra_household_members;
create policy household_members_member_read on public.myryra_household_members for select to authenticated using (public.myryra_is_household_member(household_id));
drop policy if exists household_tasks_member_read on public.myryra_household_tasks;
create policy household_tasks_member_read on public.myryra_household_tasks for select to authenticated using (public.myryra_is_household_member(household_id));
drop policy if exists household_log_member_read on public.myryra_household_task_log;
create policy household_log_member_read on public.myryra_household_task_log for select to authenticated using (public.myryra_is_household_member(household_id));
grant select on public.myryra_households, public.myryra_household_members, public.myryra_household_tasks, public.myryra_household_task_log to authenticated;

-- Create a house; the creator becomes its owner. At most 3 houses per person.
create or replace function public.myryra_household_create(p_name text, p_display_name text)
returns uuid
language plpgsql security definer set search_path to ''
as $function$
declare v_user uuid := (select auth.uid()); v_id uuid; v_name text := btrim(coalesce(p_name, '')); v_me text := btrim(coalesce(p_display_name, ''));
begin
  if v_user is null then raise exception 'Authentication required' using errcode = '28000'; end if;
  if char_length(v_name) not between 2 and 40 or char_length(v_me) not between 1 and 40 then raise exception 'Invalid name' using errcode = '22023'; end if;
  perform pg_advisory_xact_lock(hashtextextended(v_user::text, 9311));
  if (select count(*) from public.myryra_household_members m where m.user_id = v_user) >= 3 then raise exception 'House limit reached' using errcode = '23514'; end if;
  insert into public.myryra_households (owner_id, name) values (v_user, v_name) returning id into v_id;
  insert into public.myryra_household_members (household_id, user_id, display_name, role) values (v_id, v_user, v_me, 'owner');
  return v_id;
end;
$function$;

-- Any member can create an invite link (valid 7 days, single use).
create or replace function public.myryra_household_invite(p_household uuid)
returns text
language plpgsql security definer set search_path to ''
as $function$
declare v_user uuid := (select auth.uid()); v_token text := encode(extensions.gen_random_bytes(16), 'hex');
begin
  if v_user is null then raise exception 'Authentication required' using errcode = '28000'; end if;
  if not public.myryra_is_household_member(p_household) then raise exception 'House not found' using errcode = 'P0002'; end if;
  if (select count(*) from public.myryra_household_members m where m.household_id = p_household) >= 8 then raise exception 'Member limit reached' using errcode = '23514'; end if;
  insert into public.myryra_household_invites (token, household_id, created_by) values (v_token, p_household, v_user);
  return v_token;
end;
$function$;

-- Preview before joining: the house name and who invited (no ids).
create or replace function public.myryra_household_invite_preview(p_token text)
returns table (house_name text, invited_by text, status text)
language sql stable security definer set search_path to ''
as $function$
  select h.name,
         (select m.display_name from public.myryra_household_members m where m.household_id = i.household_id and m.user_id = i.created_by),
         case when i.used_at is not null then case when i.used_by = (select auth.uid()) then 'joined' else 'used' end
              when i.expires_at < now() then 'expired'
              when exists (select 1 from public.myryra_household_members m where m.household_id = i.household_id and m.user_id = (select auth.uid())) then 'member'
              else 'open' end
  from public.myryra_household_invites i join public.myryra_households h on h.id = i.household_id
  where (select auth.uid()) is not null and p_token ~ '^[0-9a-f]{32}$' and i.token = p_token
  limit 1;
$function$;

create or replace function public.myryra_household_join(p_token text, p_display_name text)
returns uuid
language plpgsql security definer set search_path to ''
as $function$
declare v_user uuid := (select auth.uid()); v_inv public.myryra_household_invites%rowtype; v_me text := btrim(coalesce(p_display_name, ''));
begin
  if v_user is null then raise exception 'Authentication required' using errcode = '28000'; end if;
  if p_token !~ '^[0-9a-f]{32}$' or char_length(v_me) not between 1 and 40 then raise exception 'Invalid input' using errcode = '22023'; end if;
  select * into v_inv from public.myryra_household_invites i where i.token = p_token for update;
  if not found or v_inv.expires_at < now() then raise exception 'Invite not found' using errcode = 'P0002'; end if;
  if exists (select 1 from public.myryra_household_members m where m.household_id = v_inv.household_id and m.user_id = v_user) then return v_inv.household_id; end if;
  if v_inv.used_at is not null then raise exception 'Invite already used' using errcode = '23505'; end if;
  perform pg_advisory_xact_lock(hashtextextended(v_user::text, 9311));
  if (select count(*) from public.myryra_household_members m where m.user_id = v_user) >= 3 then raise exception 'House limit reached' using errcode = '23514'; end if;
  perform pg_advisory_xact_lock(hashtextextended(v_inv.household_id::text, 9312));
  if (select count(*) from public.myryra_household_members m where m.household_id = v_inv.household_id) >= 8 then raise exception 'Member limit reached' using errcode = '23514'; end if;
  insert into public.myryra_household_members (household_id, user_id, display_name, role) values (v_inv.household_id, v_user, v_me, 'member');
  update public.myryra_household_invites set used_by = v_user, used_at = now() where token = p_token;
  return v_inv.household_id;
end;
$function$;

-- Leave (anyone) or remove someone (owner only). The owner cannot leave while others remain;
-- when the last person leaves, the house and its tasks are deleted.
create or replace function public.myryra_household_remove(p_household uuid, p_user uuid)
returns boolean
language plpgsql security definer set search_path to ''
as $function$
declare v_user uuid := (select auth.uid()); v_owner uuid;
begin
  if v_user is null then raise exception 'Authentication required' using errcode = '28000'; end if;
  select owner_id into v_owner from public.myryra_households where id = p_household for update;
  if v_owner is null or not public.myryra_is_household_member(p_household) then raise exception 'House not found' using errcode = 'P0002'; end if;
  if p_user <> v_user and v_user <> v_owner then raise exception 'Only the owner removes people' using errcode = '42501'; end if;
  if p_user = v_owner and exists (select 1 from public.myryra_household_members m where m.household_id = p_household and m.user_id <> v_owner) then
    raise exception 'Owner must be the last to leave' using errcode = '23514';
  end if;
  delete from public.myryra_household_members where household_id = p_household and user_id = p_user;
  update public.myryra_household_tasks set assignee_id = null, updated_at = now() where household_id = p_household and assignee_id = p_user;
  if not exists (select 1 from public.myryra_household_members m where m.household_id = p_household) then
    delete from public.myryra_households where id = p_household;
  end if;
  return true;
end;
$function$;

-- Tasks: any member creates, edits, assigns (to a member) and completes. A repeating task comes back
-- with the next date; every completion goes to the history.
create or replace function public.myryra_household_task_save(p_household uuid, p_task uuid, p_title text, p_assignee uuid, p_due date, p_repeat text)
returns uuid
language plpgsql security definer set search_path to ''
as $function$
declare v_user uuid := (select auth.uid()); v_id uuid; v_title text := btrim(coalesce(p_title, '')); v_repeat text := coalesce(p_repeat, 'none');
begin
  if v_user is null then raise exception 'Authentication required' using errcode = '28000'; end if;
  if not public.myryra_is_household_member(p_household) then raise exception 'House not found' using errcode = 'P0002'; end if;
  if char_length(v_title) not between 1 and 120 or v_repeat not in ('none', 'daily', 'weekly') then raise exception 'Invalid task' using errcode = '22023'; end if;
  if p_assignee is not null and not exists (select 1 from public.myryra_household_members m where m.household_id = p_household and m.user_id = p_assignee) then
    raise exception 'Assignee is not a member' using errcode = '22023';
  end if;
  if p_task is null then
    if (select count(*) from public.myryra_household_tasks t where t.household_id = p_household and t.status = 'open') >= 300 then raise exception 'Task limit reached' using errcode = '23514'; end if;
    insert into public.myryra_household_tasks (household_id, title, assignee_id, due_on, repeat, created_by)
    values (p_household, v_title, p_assignee, p_due, v_repeat, v_user) returning id into v_id;
  else
    update public.myryra_household_tasks set title = v_title, assignee_id = p_assignee, due_on = p_due, repeat = v_repeat, updated_at = now()
    where id = p_task and household_id = p_household returning id into v_id;
    if v_id is null then raise exception 'Task not found' using errcode = 'P0002'; end if;
  end if;
  return v_id;
end;
$function$;

create or replace function public.myryra_household_task_done(p_task uuid, p_today date)
returns text
language plpgsql security definer set search_path to ''
as $function$
declare v_user uuid := (select auth.uid()); v_t public.myryra_household_tasks%rowtype; v_base date;
begin
  if v_user is null then raise exception 'Authentication required' using errcode = '28000'; end if;
  select * into v_t from public.myryra_household_tasks where id = p_task for update;
  if not found or not public.myryra_is_household_member(v_t.household_id) then raise exception 'Task not found' using errcode = 'P0002'; end if;
  if v_t.status = 'done' then return 'done'; end if;
  insert into public.myryra_household_task_log (household_id, task_id, title, user_id) values (v_t.household_id, v_t.id, v_t.title, v_user);
  if v_t.repeat = 'none' then
    update public.myryra_household_tasks set status = 'done', updated_at = now() where id = p_task;
    return 'done';
  end if;
  -- Next date: from the later of the due date and today, so a late chore does not pile up.
  v_base := greatest(coalesce(v_t.due_on, p_today), p_today);
  update public.myryra_household_tasks set due_on = v_base + case when v_t.repeat = 'daily' then 1 else 7 end, updated_at = now() where id = p_task;
  return 'repeat';
end;
$function$;

create or replace function public.myryra_household_task_delete(p_task uuid)
returns boolean
language plpgsql security definer set search_path to ''
as $function$
declare v_house uuid;
begin
  if (select auth.uid()) is null then raise exception 'Authentication required' using errcode = '28000'; end if;
  select household_id into v_house from public.myryra_household_tasks where id = p_task;
  if v_house is null or not public.myryra_is_household_member(v_house) then raise exception 'Task not found' using errcode = 'P0002'; end if;
  delete from public.myryra_household_tasks where id = p_task;
  return true;
end;
$function$;

revoke execute on function public.myryra_household_create(text, text), public.myryra_household_invite(uuid), public.myryra_household_invite_preview(text),
  public.myryra_household_join(text, text), public.myryra_household_remove(uuid, uuid), public.myryra_household_task_save(uuid, uuid, text, uuid, date, text),
  public.myryra_household_task_done(uuid, date), public.myryra_household_task_delete(uuid) from public, anon;
grant execute on function public.myryra_household_create(text, text), public.myryra_household_invite(uuid), public.myryra_household_invite_preview(text),
  public.myryra_household_join(text, text), public.myryra_household_remove(uuid, uuid), public.myryra_household_task_save(uuid, uuid, text, uuid, date, text),
  public.myryra_household_task_done(uuid, date), public.myryra_household_task_delete(uuid) to authenticated, service_role;
