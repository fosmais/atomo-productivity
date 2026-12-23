-- MYRYRA — Casa: um link de convite só para o grupo todo.
-- Antes cada link servia para uma pessoa. Agora vale por 7 dias para quantas pessoas couberem na casa (até 8),
-- pode ser desativado e deixa de valer quando alguém é removido (senão a pessoa voltaria pelo mesmo link).
-- Links já enviados e ainda no prazo passam a valer para o grupo. used_by/used_at guardam só a primeira entrada.

alter table public.myryra_household_invites add column if not exists revoked_at timestamptz;

-- Any member gets an invite link. Asking again returns the same link while it still has a day left.
create or replace function public.myryra_household_invite(p_household uuid)
returns text
language plpgsql security definer set search_path to ''
as $function$
declare v_user uuid := (select auth.uid()); v_token text;
begin
  if v_user is null then raise exception 'Authentication required' using errcode = '28000'; end if;
  if not public.myryra_is_household_member(p_household) then raise exception 'House not found' using errcode = 'P0002'; end if;
  if (select count(*) from public.myryra_household_members m where m.household_id = p_household) >= 8 then raise exception 'House is full' using errcode = '55000'; end if;
  select i.token into v_token from public.myryra_household_invites i
    where i.household_id = p_household and i.created_by = v_user and i.revoked_at is null and i.expires_at > now() + interval '1 day'
    order by i.expires_at desc limit 1;
  if v_token is not null then return v_token; end if;
  v_token := encode(extensions.gen_random_bytes(16), 'hex');
  insert into public.myryra_household_invites (token, household_id, created_by) values (v_token, p_household, v_user);
  return v_token;
end;
$function$;

-- Turn links off: who created the house turns off all of them; anyone else, only their own.
create or replace function public.myryra_household_invite_revoke(p_household uuid)
returns integer
language plpgsql security definer set search_path to ''
as $function$
declare v_user uuid := (select auth.uid()); v_owner uuid; v_n integer;
begin
  if v_user is null then raise exception 'Authentication required' using errcode = '28000'; end if;
  select owner_id into v_owner from public.myryra_households where id = p_household for update;
  if v_owner is null or not public.myryra_is_household_member(p_household) then raise exception 'House not found' using errcode = 'P0002'; end if;
  update public.myryra_household_invites set revoked_at = now()
    where household_id = p_household and revoked_at is null and (v_user = v_owner or created_by = v_user);
  get diagnostics v_n = row_count;
  return v_n;
end;
$function$;

create or replace function public.myryra_household_invite_preview(p_token text)
returns table (house_name text, invited_by text, status text)
language sql stable security definer set search_path to ''
as $function$
  select h.name,
         (select m.display_name from public.myryra_household_members m where m.household_id = i.household_id and m.user_id = i.created_by),
         case when exists (select 1 from public.myryra_household_members m where m.household_id = i.household_id and m.user_id = (select auth.uid())) then 'member'
              when i.revoked_at is not null then 'revoked'
              when i.expires_at < now() then 'expired'
              when (select count(*) from public.myryra_household_members m where m.household_id = i.household_id) >= 8 then 'full'
              else 'open' end
  from public.myryra_household_invites i join public.myryra_households h on h.id = i.household_id
  where (select auth.uid()) is not null and p_token ~ '^[0-9a-f]{32}$' and i.token = p_token
  limit 1;
$function$;

create or replace function public.myryra_household_join(p_token text, p_display_name text)
returns uuid
language plpgsql security definer set search_path to ''
as $function$
declare v_user uuid := (select auth.uid()); v_house uuid; v_me text := btrim(coalesce(p_display_name, ''));
begin
  if v_user is null then raise exception 'Authentication required' using errcode = '28000'; end if;
  if p_token is null or p_token !~ '^[0-9a-f]{32}$' or char_length(v_me) not between 1 and 40 then raise exception 'Invalid input' using errcode = '22023'; end if;
  select i.household_id into v_house from public.myryra_household_invites i where i.token = p_token;
  -- The house row is the lock shared with leave/remove/revoke: people joining together never pass 8.
  perform 1 from public.myryra_households h where h.id = v_house for update;
  if not found then raise exception 'Invite not found' using errcode = 'P0002'; end if;
  if exists (select 1 from public.myryra_household_members m where m.household_id = v_house and m.user_id = v_user) then return v_house; end if;
  if not exists (select 1 from public.myryra_household_invites i where i.token = p_token and i.revoked_at is null and i.expires_at >= now()) then
    raise exception 'Invite not found' using errcode = 'P0002';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(v_user::text, 9311));
  if (select count(*) from public.myryra_household_members m where m.user_id = v_user) >= 3 then raise exception 'House limit reached' using errcode = '23514'; end if;
  if (select count(*) from public.myryra_household_members m where m.household_id = v_house) >= 8 then raise exception 'House is full' using errcode = '55000'; end if;
  insert into public.myryra_household_members (household_id, user_id, display_name, role) values (v_house, v_user, v_me, 'member');
  update public.myryra_household_invites set used_by = v_user, used_at = now() where token = p_token and used_at is null;
  return v_house;
end;
$function$;

-- Same as before, plus: removing someone turns off the house's links.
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
  if p_user <> v_user then
    update public.myryra_household_invites set revoked_at = now() where household_id = p_household and revoked_at is null;
  end if;
  if not exists (select 1 from public.myryra_household_members m where m.household_id = p_household) then
    delete from public.myryra_households where id = p_household;
  end if;
  return true;
end;
$function$;

revoke execute on function public.myryra_household_invite_revoke(uuid) from public, anon;
grant execute on function public.myryra_household_invite_revoke(uuid) to authenticated, service_role;
