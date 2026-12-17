-- MIKA no WhatsApp: link a WhatsApp number to a MYRYRA account (one-time code typed in WhatsApp),
-- idempotency for inbound webhook messages, and a per-day counter (cost guard).
create table if not exists public.myryra_whatsapp_links (
  owner_id uuid primary key references auth.users(id) on delete cascade,
  wa_id text not null unique check (wa_id ~ '^[0-9]{8,15}$'),
  linked_at timestamptz not null default now()
);
create table if not exists public.myryra_whatsapp_link_codes (
  owner_id uuid primary key references auth.users(id) on delete cascade,
  code text not null unique check (code ~ '^[0-9]{6}$'),
  expires_at timestamptz not null
);
create table if not exists public.myryra_whatsapp_messages (
  wa_message_id text primary key check (char_length(wa_message_id) between 4 and 200),
  wa_id text not null check (wa_id ~ '^[0-9]{8,15}$'),
  owner_id uuid references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);
create index if not exists myryra_whatsapp_messages_wa_day on public.myryra_whatsapp_messages (wa_id, created_at desc);

alter table public.myryra_whatsapp_links enable row level security;
alter table public.myryra_whatsapp_link_codes enable row level security;
alter table public.myryra_whatsapp_messages enable row level security;

-- The person can see and remove their own link; codes and messages are server-only (service role).
drop policy if exists whatsapp_links_owner_select on public.myryra_whatsapp_links;
create policy whatsapp_links_owner_select on public.myryra_whatsapp_links for select to authenticated using (owner_id = (select auth.uid()));
drop policy if exists whatsapp_links_owner_delete on public.myryra_whatsapp_links;
create policy whatsapp_links_owner_delete on public.myryra_whatsapp_links for delete to authenticated using (owner_id = (select auth.uid()));
revoke all on public.myryra_whatsapp_link_codes from anon, authenticated;
revoke all on public.myryra_whatsapp_messages from anon, authenticated;
revoke insert, update on public.myryra_whatsapp_links from anon, authenticated;
grant select, delete on public.myryra_whatsapp_links to authenticated;
revoke all on public.myryra_whatsapp_links from anon;
