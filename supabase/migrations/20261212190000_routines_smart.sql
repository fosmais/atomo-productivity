-- Rotinas inteligentes: na hora marcada a MIKA faz um trabalho (resumir, analisar, sugerir) com os dados
-- da própria pessoa e manda o resultado. O pedido fica em message (até 400 caracteres); o resultado completo
-- de cada execução fica em myryra_routine_runs.detail.
alter table public.myryra_routines add column if not exists mode text not null default 'lembrete' check (mode in ('lembrete','inteligente'));
alter table public.myryra_routines drop constraint if exists myryra_routines_message_check;
alter table public.myryra_routines add constraint myryra_routines_message_check check (message is null or char_length(message) between 2 and 400);
alter table public.myryra_routines add constraint myryra_routines_smart_custom_check check (mode = 'lembrete' or template = 'personalizada');
alter table public.myryra_routine_runs add column if not exists detail text check (detail is null or char_length(detail) <= 1500);
