-- MYRYRA — publica a versão 2026-12-30 da Política de Privacidade (MIKA no WhatsApp e no Telegram).
-- EXECUTAR SOMENTE APÓS APROVAÇÃO DO RESPONSÁVEL (revisão jurídica recomendada), logo depois do deploy
-- que mostra o texto novo em /privacidade. A partir daqui, todas as contas veem a tela de aceite.
-- content_hash = sha256 do texto canônico (src/content/legal/plain-text.ts).
insert into public.myryra_privacy_document_versions (document_type, version, public_url, content_hash, status, effective_at, published_at)
values
  ('privacy_notice', '2026-12-30', 'https://www.myryra.com/privacidade', '73e07e640724d54c6a1e3f9caeb25766ffa0ba21fda02f32ad3624ae3313ff74', 'published', now(), now());
