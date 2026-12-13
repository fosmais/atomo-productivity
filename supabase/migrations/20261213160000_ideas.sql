-- #64 Ideias: a pessoa anota ideias soltas e, quando quiser, transforma em plano (jornada) ou tarefa.
create table if not exists public.myryra_ideas (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  body text not null check (char_length(btrim(body)) between 2 and 2000),
  status text not null default 'capturada' check (status in ('capturada', 'planejada', 'arquivada')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists myryra_ideas_owner_idx on public.myryra_ideas(owner_id, created_at desc);
alter table public.myryra_ideas enable row level security;
create policy ideas_owner_select on public.myryra_ideas for select to authenticated using ((select auth.uid()) = owner_id);
create policy ideas_owner_insert on public.myryra_ideas for insert to authenticated with check ((select auth.uid()) = owner_id);
create policy ideas_owner_update on public.myryra_ideas for update to authenticated using ((select auth.uid()) = owner_id) with check ((select auth.uid()) = owner_id);
create policy ideas_owner_delete on public.myryra_ideas for delete to authenticated using ((select auth.uid()) = owner_id);
revoke all on public.myryra_ideas from anon;
grant select, insert, update, delete on public.myryra_ideas to authenticated;
