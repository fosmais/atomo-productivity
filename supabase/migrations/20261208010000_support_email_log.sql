-- MIKA answers support e-mails (level 1): one row per received e-mail for idempotency and a per-sender cap.
-- The sender is stored only as a keyed hash (no e-mail address at rest). Server-only table.
create table if not exists public.myryra_support_email_log (
  email_id text primary key check (char_length(email_id) between 4 and 200),
  sender_hash text not null check (sender_hash ~ '^[0-9a-f]{64}$'),
  intent text not null check (char_length(intent) <= 30),
  auto_replied boolean not null default false,
  sent_to_human boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists myryra_support_email_log_sender on public.myryra_support_email_log (sender_hash, created_at desc);
alter table public.myryra_support_email_log enable row level security;
revoke all on public.myryra_support_email_log from anon, authenticated;
