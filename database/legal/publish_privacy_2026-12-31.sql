-- MYRYRA — publica a versão 2026-12-31 da Política de Privacidade (avisos no app Android e no navegador).
-- EXECUTAR SOMENTE APÓS APROVAÇÃO DO RESPONSÁVEL (revisão jurídica recomendada), logo depois do deploy
-- que mostra o texto novo em /privacidade. A partir daqui, todas as contas veem a tela de aceite.
-- content_hash = sha256 do texto canônico (src/content/legal/plain-text.ts).
insert into public.myryra_privacy_document_versions (document_type, version, public_url, content_hash, status, effective_at, published_at)
values
  ('privacy_notice', '2026-12-31', 'https://www.myryra.com/privacidade', '66967143489626a782b7e8963d12e713ae469d0f493eede8c97e560b8dd39f3b', 'published', now(), now());
