-- MIKA Companheira (approved spec 08/12): consent + editable memory, and conversations kept for 30 days.
create table if not exists public.myryra_companion_profile (
  owner_id uuid primary key references auth.users(id) on delete cascade,
  consented_at timestamptz,
  adult_confirmed boolean not null default false,
  memory jsonb not null default '[]'::jsonb check (jsonb_typeof(memory) = 'array' and jsonb_array_length(memory) <= 20),
  proactive boolean not null default true,
  updated_at timestamptz not null default now()
);
create table if not exists public.myryra_companion_messages (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  role text not null check (role in ('user', 'assistant')),
  content text not null check (char_length(content) between 1 and 4000),
  safety boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists myryra_companion_messages_owner on public.myryra_companion_messages (owner_id, created_at desc);

alter table public.myryra_companion_profile enable row level security;
alter table public.myryra_companion_messages enable row level security;

drop policy if exists companion_profile_owner on public.myryra_companion_profile;
create policy companion_profile_owner on public.myryra_companion_profile for all to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
drop policy if exists companion_messages_owner_select on public.myryra_companion_messages;
create policy companion_messages_owner_select on public.myryra_companion_messages for select to authenticated using (owner_id = (select auth.uid()));
drop policy if exists companion_messages_owner_insert on public.myryra_companion_messages;
create policy companion_messages_owner_insert on public.myryra_companion_messages for insert to authenticated with check (owner_id = (select auth.uid()));
drop policy if exists companion_messages_owner_delete on public.myryra_companion_messages;
create policy companion_messages_owner_delete on public.myryra_companion_messages for delete to authenticated using (owner_id = (select auth.uid()));
revoke all on public.myryra_companion_profile from anon;
revoke all on public.myryra_companion_messages from anon;
revoke update on public.myryra_companion_messages from authenticated;

-- 30-day retention, daily at 04:27 (São Paulo 01:27).
do $outer$
begin
  if to_regclass('cron.job') is null then return; end if; -- environments without pg_cron (HML)
  perform cron.unschedule(jobid) from cron.job where jobname = 'myryra-companion-retention';
  perform cron.schedule('myryra-companion-retention', '27 4 * * *', $job$
    delete from public.myryra_companion_messages where created_at < now() - interval '30 days'
  $job$);
end
$outer$;
