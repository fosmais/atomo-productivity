-- Web push (aviso com o app fechado). Subscriptions are written only through MFA-guarded RPCs;
-- the dispatcher (service role) reads them and logs each notice once.
create table if not exists public.myryra_push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  endpoint text not null unique check (endpoint ~ '^https://' and length(endpoint) <= 1000),
  p256dh text not null check (p256dh ~ '^[A-Za-z0-9_-]{80,100}$'),
  auth text not null check (auth ~ '^[A-Za-z0-9_-]{16,32}$'),
  created_at timestamptz not null default now(),
  last_sent_at timestamptz,
  failure_count integer not null default 0
);
create index if not exists push_subscriptions_owner_idx on public.myryra_push_subscriptions (owner_id);
alter table public.myryra_push_subscriptions enable row level security;
revoke all on public.myryra_push_subscriptions from anon, authenticated;
grant select (id, endpoint, created_at, last_sent_at) on public.myryra_push_subscriptions to authenticated;
drop policy if exists push_subscriptions_owner_select on public.myryra_push_subscriptions;
create policy push_subscriptions_owner_select on public.myryra_push_subscriptions
  for select to authenticated using (owner_id = (select auth.uid()) and public.myryra_mfa_satisfied());

create table if not exists public.myryra_push_log (
  owner_id uuid not null references auth.users(id) on delete cascade,
  kind text not null check (kind in ('leave', 'prep', 'test')),
  ref text not null check (length(ref) <= 80),
  sent_at timestamptz not null default now(),
  primary key (owner_id, kind, ref)
);
alter table public.myryra_push_log enable row level security;
revoke all on public.myryra_push_log from anon, authenticated;

create or replace function public.myryra_save_push_subscription(p_endpoint text, p_p256dh text, p_auth text)
returns void
language plpgsql security definer set search_path to ''
as $function$
declare v_user uuid := auth.uid();
begin
  if v_user is null then raise exception 'Authentication required' using errcode = '28000'; end if;
  if not public.myryra_mfa_satisfied() then raise exception 'MFA_REQUIRED' using errcode = '42501'; end if;
  -- the same device re-subscribing (or a new login on it) moves the endpoint to the current user
  insert into public.myryra_push_subscriptions (owner_id, endpoint, p256dh, auth)
  values (v_user, p_endpoint, p_p256dh, p_auth)
  on conflict (endpoint) do update set owner_id = excluded.owner_id, p256dh = excluded.p256dh, auth = excluded.auth, failure_count = 0;
  -- keep at most 10 devices per person (oldest removed)
  delete from public.myryra_push_subscriptions where id in (
    select id from public.myryra_push_subscriptions where owner_id = v_user order by created_at desc offset 10);
end;
$function$;

create or replace function public.myryra_delete_push_subscription(p_endpoint text)
returns void
language plpgsql security definer set search_path to ''
as $function$
declare v_user uuid := auth.uid();
begin
  if v_user is null then raise exception 'Authentication required' using errcode = '28000'; end if;
  if not public.myryra_mfa_satisfied() then raise exception 'MFA_REQUIRED' using errcode = '42501'; end if;
  delete from public.myryra_push_subscriptions where owner_id = v_user and (p_endpoint is null or endpoint = p_endpoint);
end;
$function$;

revoke execute on function public.myryra_save_push_subscription(text, text, text) from public, anon;
revoke execute on function public.myryra_delete_push_subscription(text) from public, anon;
grant execute on function public.myryra_save_push_subscription(text, text, text) to authenticated;
grant execute on function public.myryra_delete_push_subscription(text) to authenticated;
