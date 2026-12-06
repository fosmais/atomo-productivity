-- Personal calendar subscription link (ICS) for Outlook, Apple Calendar and Google Calendar.
-- Only a SHA-256 hash of the secret token is stored. One active link per user; a new link revokes the old one.
create table if not exists public.myryra_calendar_feeds (
  owner_id uuid primary key references auth.users(id) on delete cascade,
  token_hash text not null unique check (token_hash ~ '^[0-9a-f]{64}$'),
  created_at timestamptz not null default now(),
  last_accessed_at timestamptz
);
alter table public.myryra_calendar_feeds enable row level security;
revoke all on public.myryra_calendar_feeds from anon, authenticated;
grant select (owner_id, created_at, last_accessed_at) on public.myryra_calendar_feeds to authenticated;
drop policy if exists calendar_feeds_owner_select on public.myryra_calendar_feeds;
create policy calendar_feeds_owner_select on public.myryra_calendar_feeds
  for select to authenticated using (owner_id = (select auth.uid()));

create or replace function public.myryra_set_calendar_feed(p_token_hash text)
returns timestamptz
language plpgsql security definer set search_path to ''
as $function$
declare v_user uuid := auth.uid(); v_at timestamptz;
begin
  if v_user is null then raise exception 'Authentication required' using errcode = '28000'; end if;
  if not public.myryra_mfa_satisfied() then raise exception 'MFA_REQUIRED' using errcode = '42501'; end if;
  if p_token_hash !~ '^[0-9a-f]{64}$' then raise exception 'Invalid token hash' using errcode = '22023'; end if;
  insert into public.myryra_calendar_feeds (owner_id, token_hash) values (v_user, p_token_hash)
  on conflict (owner_id) do update set token_hash = excluded.token_hash, created_at = now(), last_accessed_at = null
  returning created_at into v_at;
  return v_at;
end;
$function$;

create or replace function public.myryra_revoke_calendar_feed()
returns boolean
language plpgsql security definer set search_path to ''
as $function$
declare v_user uuid := auth.uid(); v_count integer;
begin
  if v_user is null then raise exception 'Authentication required' using errcode = '28000'; end if;
  if not public.myryra_mfa_satisfied() then raise exception 'MFA_REQUIRED' using errcode = '42501'; end if;
  delete from public.myryra_calendar_feeds where owner_id = v_user;
  get diagnostics v_count = row_count;
  return v_count > 0;
end;
$function$;

revoke execute on function public.myryra_set_calendar_feed(text) from public, anon;
revoke execute on function public.myryra_revoke_calendar_feed() from public, anon;
grant execute on function public.myryra_set_calendar_feed(text) to authenticated;
grant execute on function public.myryra_revoke_calendar_feed() to authenticated;
