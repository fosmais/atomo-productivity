-- MIKA no Telegram: link a private Telegram chat to a MYRYRA account (one-time code via t.me deep link),
-- idempotency for webhook updates, and the same per-day counter used as a cost guard.
create table if not exists public.myryra_telegram_links (
  owner_id uuid primary key references auth.users(id) on delete cascade,
  chat_id text not null unique check (chat_id ~ '^[0-9]{3,20}$'),
  linked_at timestamptz not null default now()
);
create table if not exists public.myryra_telegram_link_codes (
  owner_id uuid primary key references auth.users(id) on delete cascade,
  code text not null unique check (code ~ '^[0-9]{6}$'),
  expires_at timestamptz not null
);
create table if not exists public.myryra_telegram_messages (
  message_key text primary key check (char_length(message_key) between 4 and 60),
  chat_id text not null check (chat_id ~ '^[0-9]{3,20}$'),
  owner_id uuid references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);
create index if not exists myryra_telegram_messages_chat_day on public.myryra_telegram_messages (chat_id, created_at desc);

alter table public.myryra_telegram_links enable row level security;
alter table public.myryra_telegram_link_codes enable row level security;
alter table public.myryra_telegram_messages enable row level security;

-- The person can see and remove their own link; codes and messages are server-only (service role).
drop policy if exists telegram_links_owner_select on public.myryra_telegram_links;
create policy telegram_links_owner_select on public.myryra_telegram_links for select to authenticated using (owner_id = (select auth.uid()));
drop policy if exists telegram_links_owner_delete on public.myryra_telegram_links;
create policy telegram_links_owner_delete on public.myryra_telegram_links for delete to authenticated using (owner_id = (select auth.uid()));
revoke all on public.myryra_telegram_link_codes from anon, authenticated;
revoke all on public.myryra_telegram_messages from anon, authenticated;
revoke insert, update on public.myryra_telegram_links from anon, authenticated;
grant select, delete on public.myryra_telegram_links to authenticated;
revoke all on public.myryra_telegram_links from anon;
