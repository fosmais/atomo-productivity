-- Preço-alvo da viagem: a pessoa anota o preço que viu e a MIKA lembra de conferir 1x por semana.
-- Sem API de passagens: nada é buscado automaticamente; só o que a pessoa registra.
create table if not exists public.myryra_price_watches (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  origin text not null check (char_length(origin) between 2 and 60),
  destination text not null check (char_length(destination) between 2 and 60),
  travel_month text check (travel_month is null or travel_month ~ '^\d{4}-(0[1-9]|1[0-2])$'),
  target_cents bigint not null check (target_cents > 0 and target_cents <= 100000000),
  created_at timestamptz not null default now(),
  archived_at timestamptz
);
create index if not exists myryra_price_watches_owner_idx on public.myryra_price_watches(owner_id) where archived_at is null;

create table if not exists public.myryra_price_checks (
  id uuid primary key default gen_random_uuid(),
  watch_id uuid not null references public.myryra_price_watches(id) on delete cascade,
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  price_cents bigint not null check (price_cents > 0 and price_cents <= 100000000),
  seen_at timestamptz not null default now()
);
create index if not exists myryra_price_checks_watch_idx on public.myryra_price_checks(watch_id, seen_at desc);

alter table public.myryra_price_watches enable row level security;
alter table public.myryra_price_checks enable row level security;

create policy price_watches_owner_all on public.myryra_price_watches for all to authenticated
  using ((select auth.uid()) = owner_id) with check ((select auth.uid()) = owner_id);
create policy price_checks_owner_select on public.myryra_price_checks for select to authenticated
  using ((select auth.uid()) = owner_id);
create policy price_checks_owner_insert on public.myryra_price_checks for insert to authenticated
  with check ((select auth.uid()) = owner_id and exists (select 1 from public.myryra_price_watches w where w.id = watch_id and w.owner_id = (select auth.uid())));
create policy price_checks_owner_delete on public.myryra_price_checks for delete to authenticated
  using ((select auth.uid()) = owner_id);

revoke all on public.myryra_price_watches, public.myryra_price_checks from anon;
grant select, insert, update, delete on public.myryra_price_watches to authenticated;
grant select, insert, delete on public.myryra_price_checks to authenticated;
