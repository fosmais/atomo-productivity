-- Rotinas personalizadas: a MIKA cria uma rotina com o nome e a mensagem que a pessoa pediu.
-- Os 8 modelos continuam únicos por pessoa; personalizadas podem ser várias (limite aplicado na API).
alter table public.myryra_routines drop constraint if exists myryra_routines_owner_id_template_key;
alter table public.myryra_routines drop constraint if exists myryra_routines_template_check;
alter table public.myryra_routines add constraint myryra_routines_template_check
  check (template in ('bom_dia','fechar_dia','resumo_semana','cofrinho','volta_suave','estudar','tarefas_semana','pausa','personalizada'));
alter table public.myryra_routines add column if not exists title text check (title is null or char_length(title) between 2 and 60);
alter table public.myryra_routines add column if not exists message text check (message is null or char_length(message) between 2 and 200);
alter table public.myryra_routines add constraint myryra_routines_custom_text_check
  check ((template = 'personalizada') = (title is not null and message is not null));
create unique index if not exists myryra_routines_owner_template_uidx on public.myryra_routines(owner_id, template) where template <> 'personalizada';
