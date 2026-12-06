-- "Meus gostos": preferences the user explicitly fills in so the MIKA Concierge can personalize suggestions.
-- One row per user, owner-only (RLS + MFA), editable and deletable at any time (LGPD).
create table if not exists public.myryra_user_tastes (
  owner_id uuid primary key references auth.users(id) on delete cascade,
  tastes jsonb not null default '{}'::jsonb check (jsonb_typeof(tastes) = 'object' and pg_column_size(tastes) <= 8192),
  updated_at timestamptz not null default now()
);
alter table public.myryra_user_tastes enable row level security;
revoke all on public.myryra_user_tastes from anon, authenticated;
grant select on public.myryra_user_tastes to authenticated;
drop policy if exists user_tastes_owner_select on public.myryra_user_tastes;
create policy user_tastes_owner_select on public.myryra_user_tastes
  for select to authenticated using (owner_id = (select auth.uid()) and public.myryra_mfa_satisfied());

create or replace function public.myryra_save_user_tastes(p_tastes jsonb)
returns timestamptz
language plpgsql security definer set search_path to ''
as $function$
declare v_user uuid := auth.uid(); v_at timestamptz;
begin
  if v_user is null then raise exception 'Authentication required' using errcode = '28000'; end if;
  if not public.myryra_mfa_satisfied() then raise exception 'MFA_REQUIRED' using errcode = '42501'; end if;
  if p_tastes is null or jsonb_typeof(p_tastes) <> 'object' or pg_column_size(p_tastes) > 8192 then
    raise exception 'Invalid tastes' using errcode = '22023';
  end if;
  insert into public.myryra_user_tastes (owner_id, tastes, updated_at) values (v_user, p_tastes, now())
  on conflict (owner_id) do update set tastes = excluded.tastes, updated_at = now()
  returning updated_at into v_at;
  return v_at;
end;
$function$;

create or replace function public.myryra_delete_user_tastes()
returns boolean
language plpgsql security definer set search_path to ''
as $function$
declare v_user uuid := auth.uid(); v_count integer;
begin
  if v_user is null then raise exception 'Authentication required' using errcode = '28000'; end if;
  if not public.myryra_mfa_satisfied() then raise exception 'MFA_REQUIRED' using errcode = '42501'; end if;
  delete from public.myryra_user_tastes where owner_id = v_user;
  get diagnostics v_count = row_count;
  return v_count > 0;
end;
$function$;

revoke execute on function public.myryra_save_user_tastes(jsonb) from public, anon;
revoke execute on function public.myryra_delete_user_tastes() from public, anon;
grant execute on function public.myryra_save_user_tastes(jsonb) to authenticated;
grant execute on function public.myryra_delete_user_tastes() to authenticated;
