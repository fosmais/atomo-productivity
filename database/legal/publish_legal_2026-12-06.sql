-- MYRYRA — publica a versão 2026-12-06 dos Termos de Uso e da Política de Privacidade.
-- EXECUTAR SOMENTE APÓS APROVAÇÃO DO RESPONSÁVEL (revisão jurídica recomendada),
-- junto com o deploy que troca os links para /termos e /privacidade.
-- content_hash = sha256 do texto canônico (src/content/legal/plain-text.ts).
insert into public.myryra_privacy_document_versions (document_type, version, public_url, content_hash, status, effective_at, published_at)
values
  ('terms', '2026-12-06', 'https://www.myryra.com/termos', '0ae095ad3b360900bff6d2bf84df3736fda191938a6bbe1b525a138b89a01292', 'published', now(), now()),
  ('privacy_notice', '2026-12-06', 'https://www.myryra.com/privacidade', '01062d5cf58ad32a66ef99a79cbc297f64c439f962678ee2b10b4036c269c48d', 'published', now(), now());
