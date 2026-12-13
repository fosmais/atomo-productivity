-- #58: jornadas não podem mais ser apagadas de vez pelo app ou pela API com a chave pública.
-- "Excluir" já arquiva (status 'archived'); agora o banco também barra DELETE direto de quem está logado.
-- Excluir a conta (LGPD) continua apagando tudo, pelo servidor (service_role), como antes.
drop policy if exists journeys_delete_owner on public.myryra_journeys;
revoke delete on public.myryra_journeys from anon, authenticated;
