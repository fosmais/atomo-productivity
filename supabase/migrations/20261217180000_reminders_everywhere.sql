-- Lembretes da MIKA no app e no Telegram: new notice kinds + per-chat pause switch.
alter table public.myryra_push_log drop constraint if exists myryra_push_log_kind_check;
alter table public.myryra_push_log add constraint myryra_push_log_kind_check check (kind = any (array[
  'leave','prep','test','review','weekly_email','buddy_nudge','cheer','lesson','companion','price_check','routine','trial',
  'agenda','event_reminder','event_soon','tasks_idle'
]));

-- "parar lembretes" / "ativar lembretes" in the chat. Server-only tables keep their existing grants.
alter table public.myryra_telegram_links add column if not exists reminders boolean not null default true;
alter table public.myryra_whatsapp_links add column if not exists reminders boolean not null default true;

-- Due-reminder lookup by the 5-minute dispatcher.
create index if not exists event_reminders_pending_due on public.event_reminders (remind_at) where status = 'pending';
