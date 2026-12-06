-- MYRYRA — Portfólio de conquistas (estratégia E10).
-- Opt-in public page at /p/<handle> listing the owner's ACTIVE progress certificates.
-- Nothing new is exposed beyond what each certificate already shows; the owner chooses
-- the handle, name and headline, and can switch the page off at any time.

create table if not exists public.myryra_public_profiles (
  owner_id uuid primary key references auth.users(id) on delete cascade,
  handle text not null unique,
  display_name text not null,
  headline text,
  enabled boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint public_profile_handle_format check (handle ~ '^[a-z0-9](?:[a-z0-9-]{1,28}[a-z0-9])$'),
  constraint public_profile_name_len check (char_length(display_name) between 1 and 40),
  constraint public_profile_headline_len check (headline is null or char_length(headline) <= 80)
);

alter table public.myryra_public_profiles enable row level security;
drop policy if exists public_profiles_owner_read on public.myryra_public_profiles;
create policy public_profiles_owner_read on public.myryra_public_profiles
  as permissive for select to authenticated using ((select auth.uid()) = owner_id);
revoke all on public.myryra_public_profiles from anon, authenticated;
grant select on public.myryra_public_profiles to authenticated;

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

-- Public read by handle. Returns rows only when the owner enabled the page.
create or replace function public.myryra_get_public_portfolio(p_handle text)
returns table (display_name text, headline text, certificate_token text, journey_title text,
               verified_missions integer, completed_missions integer, total_missions integer,
               last_verified_at timestamptz, issued_at timestamptz)
language sql stable security definer set search_path to ''
as $function$
  select p.display_name, p.headline, c.public_token, c.journey_title,
         c.verified_missions, c.completed_missions, c.total_missions, c.last_verified_at, c.issued_at
  from public.myryra_public_profiles p
  left join public.myryra_progress_certificates c on c.owner_id = p.owner_id and c.revoked_at is null
  where p.enabled and lower(coalesce(p_handle, '')) ~ '^[a-z0-9](?:[a-z0-9-]{1,28}[a-z0-9])$' and p.handle = lower(p_handle)
  order by c.verified_missions desc nulls last, c.issued_at desc
  limit 50;
$function$;

revoke execute on function public.myryra_save_public_profile(text, text, text, boolean) from public, anon;
revoke execute on function public.myryra_get_public_portfolio(text) from public;
grant execute on function public.myryra_save_public_profile(text, text, text, boolean) to authenticated, service_role;
grant execute on function public.myryra_get_public_portfolio(text) to anon, authenticated, service_role;
