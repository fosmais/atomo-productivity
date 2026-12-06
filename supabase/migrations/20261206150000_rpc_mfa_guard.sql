-- MYRYRA — MFA guard inside SECURITY DEFINER RPCs (P0 segurança).
-- The web routes already require aal2 for users with a verified authenticator, but these RPCs
-- are also reachable directly through the Supabase REST API. A stolen password alone (aal1)
-- must not be able to issue certificates, manage goal buddies or publish a portfolio.
-- Users without a verified factor are unaffected. Public token/handle readers are not changed.

create or replace function public.myryra_mfa_satisfied()
returns boolean
language sql stable security definer set search_path to ''
as $function$
  select coalesce((select auth.jwt()) ->> 'aal', 'aal1') = 'aal2'
      or not exists (select 1 from auth.mfa_factors f where f.user_id = (select auth.uid()) and f.status = 'verified');
$function$;
revoke execute on function public.myryra_mfa_satisfied() from public, anon;
grant execute on function public.myryra_mfa_satisfied() to authenticated, service_role;

create or replace function public.myryra_issue_progress_certificate(p_journey_id uuid, p_display_name text, p_show_title boolean)
returns table (public_token text, verified_missions integer, completed_missions integer, total_missions integer, issued_at timestamptz)
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_owner uuid := (select auth.uid());
  v_title text;
  v_status text;
  v_name text := nullif(btrim(coalesce(p_display_name, '')), '');
  v_verified integer;
  v_completed integer;
  v_total integer;
  v_last timestamptz;
  v_token text := encode(extensions.gen_random_bytes(16), 'hex');
  v_issued timestamptz := now();
begin
  if not public.myryra_mfa_satisfied() then raise exception 'MFA required' using errcode = '42501'; end if;
  if v_owner is null then raise exception 'Authentication required' using errcode = '28000'; end if;
  if v_name is not null and (char_length(v_name) > 40 or v_name !~ '^[[:alpha:]][[:alpha:] .''-]*$') then
    raise exception 'Invalid display name' using errcode = '22023';
  end if;

  select j.title, j.status into v_title, v_status
  from public.myryra_journeys j where j.id = p_journey_id and j.owner_id = v_owner;
  if not found then raise exception 'Journey not found' using errcode = 'P0002'; end if;

  select count(*),
         count(*) filter (where m.status = 'completed'),
         count(*) filter (where m.status = 'completed' and exists (
           select 1 from public.myryra_journey_mission_assessment_policy p
           join public.myryra_journey_learning_progress lp on lp.mission_id = m.id and lp.owner_id = v_owner
           where p.mission_id = m.id and p.owner_id = v_owner and p.requires_assessment
             and lp.assessment_passed is true and lp.assessed_at is not null
             and lp.assessment_score >= p.minimum_score)),
         max(lp2.assessed_at) filter (where lp2.assessment_passed is true)
    into v_total, v_completed, v_verified, v_last
  from public.myryra_journey_missions m
  left join public.myryra_journey_learning_progress lp2 on lp2.mission_id = m.id and lp2.owner_id = v_owner
  where m.journey_id = p_journey_id;

  if v_verified < 1 then
    raise exception 'No verified progress yet' using errcode = '23514';
  end if;

  -- One active certificate per journey: refresh replaces the previous snapshot.
  update public.myryra_progress_certificates c set revoked_at = v_issued
  where c.journey_id = p_journey_id and c.owner_id = v_owner and c.revoked_at is null;

  insert into public.myryra_progress_certificates
    (public_token, owner_id, journey_id, display_name, journey_title, verified_missions, completed_missions, total_missions, last_verified_at, content_hash, issued_at)
  values
    (v_token, v_owner, p_journey_id, v_name, case when p_show_title then left(v_title, 120) else null end,
     v_verified, v_completed, v_total, v_last,
     encode(extensions.digest(concat_ws('|', v_token, p_journey_id, coalesce(v_name,''), case when p_show_title then left(v_title,120) else '' end,
       v_verified, v_completed, v_total, coalesce(v_last::text,''), v_issued::text), 'sha256'), 'hex'),
     v_issued);

  return query select v_token, v_verified, v_completed, v_total, v_issued;
end;
$function$;

create or replace function public.myryra_revoke_progress_certificate(p_journey_id uuid)
returns boolean
language plpgsql
security definer
set search_path to ''
as $function$
declare v_owner uuid := (select auth.uid()); v_count integer;
begin
  if not public.myryra_mfa_satisfied() then raise exception 'MFA required' using errcode = '42501'; end if;
  if v_owner is null then raise exception 'Authentication required' using errcode = '28000'; end if;
  update public.myryra_progress_certificates c set revoked_at = now()
  where c.journey_id = p_journey_id and c.owner_id = v_owner and c.revoked_at is null;
  get diagnostics v_count = row_count;
  return v_count > 0;
end;
$function$;

create or replace function public.myryra_create_buddy_invite(p_journey_id uuid, p_display_name text, p_show_title boolean)
returns text
language plpgsql security definer set search_path to ''
as $function$
declare
  v_owner uuid := (select auth.uid());
  v_name text := nullif(btrim(coalesce(p_display_name, '')), '');
  v_token text := encode(extensions.gen_random_bytes(16), 'hex');
begin
  if not public.myryra_mfa_satisfied() then raise exception 'MFA required' using errcode = '42501'; end if;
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

create or replace function public.myryra_accept_buddy_invite(p_token text)
returns uuid
language plpgsql security definer set search_path to ''
as $function$
declare v_user uuid := (select auth.uid()); v_row public.myryra_journey_buddies%rowtype;
begin
  if not public.myryra_mfa_satisfied() then raise exception 'MFA required' using errcode = '42501'; end if;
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

create or replace function public.myryra_end_buddy(p_id uuid)
returns boolean
language plpgsql security definer set search_path to ''
as $function$
declare v_user uuid := (select auth.uid()); v_count integer;
begin
  if not public.myryra_mfa_satisfied() then raise exception 'MFA required' using errcode = '42501'; end if;
  if v_user is null then raise exception 'Authentication required' using errcode = '28000'; end if;
  update public.myryra_journey_buddies set ended_at = now()
  where id = p_id and ended_at is null and (owner_id = v_user or buddy_id = v_user);
  get diagnostics v_count = row_count;
  return v_count > 0;
end;
$function$;

create or replace function public.myryra_save_public_profile(p_handle text, p_display_name text, p_headline text, p_enabled boolean)
returns text
language plpgsql security definer set search_path to ''
as $function$
declare
  v_owner uuid := (select auth.uid());
  v_handle text := lower(btrim(coalesce(p_handle, '')));
  v_name text := nullif(btrim(coalesce(p_display_name, '')), '');
  v_headline text := nullif(btrim(coalesce(p_headline, '')), '');
begin
  if not public.myryra_mfa_satisfied() then raise exception 'MFA required' using errcode = '42501'; end if;
  if v_owner is null then raise exception 'Authentication required' using errcode = '28000'; end if;
  if v_handle !~ '^[a-z0-9](?:[a-z0-9-]{1,28}[a-z0-9])$' or v_handle in ('admin','myryra','mika','suporte','support','api','login','www') then
    raise exception 'Invalid handle' using errcode = '22023';
  end if;
  if v_name is null or char_length(v_name) > 40 or v_name !~ '^[[:alpha:]][[:alpha:] .''-]*$' then
    raise exception 'Invalid display name' using errcode = '22023';
  end if;
  if v_headline is not null and char_length(v_headline) > 80 then
    raise exception 'Headline too long' using errcode = '22023';
  end if;
  insert into public.myryra_public_profiles (owner_id, handle, display_name, headline, enabled)
  values (v_owner, v_handle, v_name, v_headline, coalesce(p_enabled, false))
  on conflict (owner_id) do update
    set handle = excluded.handle, display_name = excluded.display_name, headline = excluded.headline,
        enabled = excluded.enabled, updated_at = now();
  return v_handle;
exception when unique_violation then
  raise exception 'Handle taken' using errcode = '23505';
end;
$function$;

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
  where (select auth.uid()) is not null and public.myryra_mfa_satisfied() and p_token ~ '^[0-9a-f]{32}$' and b.invite_token = p_token
  limit 1;
$function$;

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
  where b.buddy_id = (select auth.uid()) and b.ended_at is null and public.myryra_mfa_satisfied()
  order by b.accepted_at desc
  limit 20;
$function$;
