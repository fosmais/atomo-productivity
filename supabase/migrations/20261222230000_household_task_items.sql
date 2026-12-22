-- MYRYRA — Casa: detalhes da tarefa e lista de itens (compras, o que levar, passos) que todos marcam juntos.
-- Cada item é uma linha própria: duas pessoas podem marcar itens ao mesmo tempo sem uma apagar o que a outra fez.
-- Só acrescenta: a função de salvar que já está no ar continua valendo.

alter table public.myryra_household_tasks add column if not exists details text;
alter table public.myryra_household_tasks drop constraint if exists household_task_details_len;
alter table public.myryra_household_tasks add constraint household_task_details_len check (details is null or char_length(details) between 1 and 500);

create table if not exists public.myryra_household_task_items (
  id uuid primary key default gen_random_uuid(),
  position bigint generated always as identity,
  task_id uuid not null references public.myryra_household_tasks(id) on delete cascade,
  household_id uuid not null references public.myryra_households(id) on delete cascade,
  text text not null,
  done boolean not null default false,
  done_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  constraint household_item_text_len check (char_length(btrim(text)) between 1 and 120)
);
create index if not exists household_items_task_idx on public.myryra_household_task_items (task_id, position);
create index if not exists household_items_house_idx on public.myryra_household_task_items (household_id);

alter table public.myryra_household_task_items enable row level security;
revoke all on public.myryra_household_task_items from anon, authenticated;
drop policy if exists household_items_member_read on public.myryra_household_task_items;
create policy household_items_member_read on public.myryra_household_task_items for select to authenticated using (public.myryra_is_household_member(household_id));
grant select on public.myryra_household_task_items to authenticated;

-- Add items to an open task (any member). At most 100 per task.
create or replace function public.myryra_household_items_add(p_task uuid, p_texts text[])
returns integer
language plpgsql security definer set search_path to ''
as $function$
declare v_t public.myryra_household_tasks%rowtype; v_n integer := coalesce(cardinality(p_texts), 0);
begin
  if (select auth.uid()) is null then raise exception 'Authentication required' using errcode = '28000'; end if;
  select * into v_t from public.myryra_household_tasks where id = p_task for update;
  if not found or v_t.status <> 'open' or not public.myryra_is_household_member(v_t.household_id) then raise exception 'Task not found' using errcode = 'P0002'; end if;
  if v_n < 1 or exists (select 1 from unnest(p_texts) x where x is null or char_length(btrim(x)) not between 1 and 120) then raise exception 'Invalid item' using errcode = '22023'; end if;
  if (select count(*) from public.myryra_household_task_items i where i.task_id = p_task) + v_n > 100 then raise exception 'Item limit reached' using errcode = '54000'; end if;
  insert into public.myryra_household_task_items (task_id, household_id, text)
  select p_task, v_t.household_id, btrim(x) from unnest(p_texts) with ordinality as u(x, n) order by n;
  return v_n;
end;
$function$;

-- Tick or untick one item (any member).
create or replace function public.myryra_household_item_set(p_item uuid, p_done boolean)
returns boolean
language plpgsql security definer set search_path to ''
as $function$
declare v_user uuid := (select auth.uid()); v_house uuid;
begin
  if v_user is null then raise exception 'Authentication required' using errcode = '28000'; end if;
  if p_done is null then raise exception 'Invalid item' using errcode = '22023'; end if;
  select household_id into v_house from public.myryra_household_task_items where id = p_item;
  if v_house is null or not public.myryra_is_household_member(v_house) then raise exception 'Item not found' using errcode = 'P0002'; end if;
  update public.myryra_household_task_items set done = p_done, done_by = case when p_done then v_user end where id = p_item and done is distinct from p_done;
  return p_done;
end;
$function$;

create or replace function public.myryra_household_item_delete(p_item uuid)
returns boolean
language plpgsql security definer set search_path to ''
as $function$
declare v_house uuid;
begin
  if (select auth.uid()) is null then raise exception 'Authentication required' using errcode = '28000'; end if;
  select household_id into v_house from public.myryra_household_task_items where id = p_item;
  if v_house is null or not public.myryra_is_household_member(v_house) then raise exception 'Item not found' using errcode = 'P0002'; end if;
  delete from public.myryra_household_task_items where id = p_item;
  return true;
end;
$function$;

-- Save the task with its details and, optionally, new items: all or nothing. Existing items are never replaced here.
create or replace function public.myryra_household_task_save_full(p_household uuid, p_task uuid, p_title text, p_assignee uuid, p_due date, p_repeat text, p_details text, p_items text[])
returns uuid
language plpgsql security definer set search_path to ''
as $function$
declare v_id uuid; v_details text := nullif(btrim(coalesce(p_details, '')), '');
begin
  if char_length(v_details) > 500 then raise exception 'Invalid details' using errcode = '22023'; end if;
  v_id := public.myryra_household_task_save(p_household, p_task, p_title, p_assignee, p_due, p_repeat);
  update public.myryra_household_tasks set details = v_details where id = v_id;
  if coalesce(cardinality(p_items), 0) > 0 then perform public.myryra_household_items_add(v_id, p_items); end if;
  return v_id;
end;
$function$;

-- Same function as before, plus: a repeating task comes back with its list unticked.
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
  update public.myryra_household_task_items set done = false, done_by = null where task_id = p_task and done;
  return 'repeat';
end;
$function$;

revoke execute on function public.myryra_household_items_add(uuid, text[]), public.myryra_household_item_set(uuid, boolean), public.myryra_household_item_delete(uuid),
  public.myryra_household_task_save_full(uuid, uuid, text, uuid, date, text, text, text[]), public.myryra_household_task_done(uuid, date) from public, anon;
grant execute on function public.myryra_household_items_add(uuid, text[]), public.myryra_household_item_set(uuid, boolean), public.myryra_household_item_delete(uuid),
  public.myryra_household_task_save_full(uuid, uuid, text, uuid, date, text, text, text[]), public.myryra_household_task_done(uuid, date) to authenticated, service_role;
