-- MYRYRA — Dupla de meta (estratégia E4).
-- The owner invites someone (by link) to follow a journey. The partner must be a
-- signed-in MYRYRA user and only ever sees live counters of verified progress:
-- no mission titles, answers, agenda or personal data beyond the name the owner chose.
-- Either side can end the pairing at any time. At most 3 active invites per journey.

create table if not exists public.myryra_journey_buddies (
  id uuid primary key default gen_random_uuid(),
  journey_id uuid not null references public.myryra_journeys(id) on delete cascade,
  owner_id uuid not null references auth.users(id) on delete cascade,
  invite_token text not null unique,
  display_name text not null,
  show_title boolean not null default false,
  buddy_id uuid references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  accepted_at timestamptz,
  ended_at timestamptz,
  constraint journey_buddy_token_format check (invite_token ~ '^[0-9a-f]{32}$'),
  constraint journey_buddy_name_len check (char_length(display_name) between 1 and 40),
  constraint journey_buddy_not_self check (buddy_id is null or buddy_id <> owner_id),
  constraint journey_buddy_accept_consistency check ((buddy_id is null) = (accepted_at is null))
);

create index if not exists journey_buddies_owner_idx on public.myryra_journey_buddies (owner_id, journey_id);
create index if not exists journey_buddies_buddy_idx on public.myryra_journey_buddies (buddy_id) where ended_at is null;
create unique index if not exists journey_buddies_one_pair on public.myryra_journey_buddies (journey_id, buddy_id) where ended_at is null and buddy_id is not null;

alter table public.myryra_journey_buddies enable row level security;
drop policy if exists journey_buddies_owner_read on public.myryra_journey_buddies;
create policy journey_buddies_owner_read on public.myryra_journey_buddies
  as permissive for select to authenticated using ((select auth.uid()) = owner_id);
revoke all on public.myryra_journey_buddies from anon, authenticated;
grant select on public.myryra_journey_buddies to authenticated;

-- Live verified-progress counters of a journey (same rule as the certificate).
create or replace function public.myryra_journey_verified_counts(p_journey_id uuid, p_owner uuid)
returns table (verified integer, completed integer, total integer, last_verified_at timestamptz)
language sql stable security definer set search_path to ''
as $function$
  select (count(*) filter (where m.status = 'completed' and exists (
           select 1 from public.myryra_journey_mission_assessment_policy p
           join public.myryra_journey_learning_progress lp on lp.mission_id = m.id and lp.owner_id = p_owner
           where p.mission_id = m.id and p.owner_id = p_owner and p.requires_assessment
             and lp.assessment_passed is true and lp.assessed_at is not null and lp.assessment_score >= p.minimum_score)))::int,
         (count(*) filter (where m.status = 'completed'))::int,
         count(*)::int,
         max(lp2.assessed_at) filter (where lp2.assessment_passed is true)
  from public.myryra_journey_missions m
  left join public.myryra_journey_learning_progress lp2 on lp2.mission_id = m.id and lp2.owner_id = p_owner
  where m.journey_id = p_journey_id;
$function$;
revoke execute on function public.myryra_journey_verified_counts(uuid, uuid) from public, anon, authenticated;
grant execute on function public.myryra_journey_verified_counts(uuid, uuid) to service_role;

create or replace function public.myryra_create_buddy_invite(p_journey_id uuid, p_display_name text, p_show_title boolean)
returns text
language plpgsql security definer set search_path to ''
as $function$
declare
  v_owner uuid := (select auth.uid());
  v_name text := nullif(btrim(coalesce(p_display_name, '')), '');
  v_token text := encode(extensions.gen_random_bytes(16), 'hex');
begin
  if v_owner is null then raise exception 'Authentication required' using errcode = '28000'; end if;
  if v_name is null or char_length(v_name) > 40 or v_name !~ '^[[:alpha:]][[:alpha:] .''-]*$' then
    raise exception 'Invalid display name' using errcode = '22023';
  end if;
  if not exists (select 1 from public.myryra_journeys j where j.id = p_journey_id and j.owner_id = v_owner and j.status <> 'archived') then
    raise exception 'Journey not found' using errcode = 'P0002';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(p_journey_id::text, 4471));
  if (select count(*) from public.myryra_journey_buddies b where b.journey_id = p_journey_id and b.ended_at is null) >= 3 then
    raise exception 'Buddy limit reached' using errcode = '23514';
  end if;
  insert into public.myryra_journey_buddies (journey_id, owner_id, invite_token, display_name, show_title)
  values (p_journey_id, v_owner, v_token, v_name, coalesce(p_show_title, false));
  return v_token;
end;
$function$;

-- Preview an invite before accepting (signed-in users only; no ids exposed).
create or replace function public.myryra_preview_buddy_invite(p_token text)
returns table (display_name text, journey_title text, status text)
language sql stable security definer set search_path to ''
as $function$
  select b.display_name,
         case when b.show_title then left(j.title, 120) else null end,
         case when b.ended_at is not null then 'ended'
              when b.buddy_id is not null then case when b.buddy_id = (select auth.uid()) then 'accepted_by_you' else 'taken' end
              when b.owner_id = (select auth.uid()) then 'own_invite'
              else 'open' end
  from public.myryra_journey_buddies b join public.myryra_journeys j on j.id = b.journey_id
  where (select auth.uid()) is not null and p_token ~ '^[0-9a-f]{32}$' and b.invite_token = p_token
  limit 1;
$function$;

create or replace function public.myryra_accept_buddy_invite(p_token text)
returns uuid
language plpgsql security definer set search_path to ''
as $function$
declare v_user uuid := (select auth.uid()); v_row public.myryra_journey_buddies%rowtype;
begin
  if v_user is null then raise exception 'Authentication required' using errcode = '28000'; end if;
  if p_token !~ '^[0-9a-f]{32}$' then raise exception 'Invite not found' using errcode = 'P0002'; end if;
  select * into v_row from public.myryra_journey_buddies b where b.invite_token = p_token for update;
  if not found or v_row.ended_at is not null then raise exception 'Invite not found' using errcode = 'P0002'; end if;
  if v_row.owner_id = v_user then raise exception 'Cannot follow your own journey' using errcode = '22023'; end if;
  if v_row.buddy_id is not null then
    if v_row.buddy_id = v_user then return v_row.id; end if;
    raise exception 'Invite already used' using errcode = '23505';
  end if;
  update public.myryra_journey_buddies set buddy_id = v_user, accepted_at = now() where id = v_row.id;
  return v_row.id;
end;
$function$;

-- Either the owner (revoke) or the partner (leave) can end a pairing.
create or replace function public.myryra_end_buddy(p_id uuid)
returns boolean
language plpgsql security definer set search_path to ''
as $function$
declare v_user uuid := (select auth.uid()); v_count integer;
begin
  if v_user is null then raise exception 'Authentication required' using errcode = '28000'; end if;
  update public.myryra_journey_buddies set ended_at = now()
  where id = p_id and ended_at is null and (owner_id = v_user or buddy_id = v_user);
  get diagnostics v_count = row_count;
  return v_count > 0;
end;
$function$;

-- Journeys the caller follows, with live verified counters only.
create or replace function public.myryra_buddy_following()
returns table (id uuid, display_name text, journey_title text, verified integer, completed integer, total integer,
               last_verified_at timestamptz, last_completed_at timestamptz, accepted_at timestamptz)
language sql stable security definer set search_path to ''
as $function$
  select b.id, b.display_name,
         case when b.show_title then left(j.title, 120) else null end,
         c.verified, c.completed, c.total, c.last_verified_at,
         (select max(m.completed_at) from public.myryra_journey_missions m where m.journey_id = j.id and m.status = 'completed'),
         b.accepted_at
  from public.myryra_journey_buddies b
  join public.myryra_journeys j on j.id = b.journey_id and j.status <> 'archived'
  cross join lateral public.myryra_journey_verified_counts(b.journey_id, b.owner_id) c
  where b.buddy_id = (select auth.uid()) and b.ended_at is null
  order by b.accepted_at desc
  limit 20;
$function$;

revoke execute on function public.myryra_create_buddy_invite(uuid, text, boolean) from public, anon;
revoke execute on function public.myryra_preview_buddy_invite(text) from public, anon;
revoke execute on function public.myryra_accept_buddy_invite(text) from public, anon;
revoke execute on function public.myryra_end_buddy(uuid) from public, anon;
revoke execute on function public.myryra_buddy_following() from public, anon;
grant execute on function public.myryra_create_buddy_invite(uuid, text, boolean) to authenticated, service_role;
grant execute on function public.myryra_preview_buddy_invite(text) to authenticated, service_role;
grant execute on function public.myryra_accept_buddy_invite(text) to authenticated, service_role;
grant execute on function public.myryra_end_buddy(uuid) to authenticated, service_role;
grant execute on function public.myryra_buddy_following() to authenticated, service_role;
