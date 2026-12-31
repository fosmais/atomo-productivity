-- Avisos no app Android: o celular entra na mesma lista dos navegadores, com um endereço próprio e sem as chaves do Web Push.
-- https://fcm.googleapis.com/myryra-app/token/<registro> (ou /fid/<instalação>, quando o Google aposentar o primeiro).
alter table public.myryra_push_subscriptions alter column p256dh drop not null;
alter table public.myryra_push_subscriptions alter column auth drop not null;
alter table public.myryra_push_subscriptions add constraint myryra_push_subscriptions_kind_check check (
  case when endpoint ~ '^https://fcm\.googleapis\.com/myryra-app/'
    then endpoint ~ '^https://fcm\.googleapis\.com/myryra-app/(token|fid)/[A-Za-z0-9_:-]+$' and length(endpoint) between 55 and 960 and p256dh is null and auth is null
    else p256dh is not null and auth is not null end);
