# MYRYRA — log de execução 06/12/2026

Continuação do `docs/AI_HANDOVER_2026-12-06.md` (branch `docs/ai-handover-20261206`, `b0efcb4`).
Status usa quatro níveis: **implementado**, **testado tecnicamente**, **homologado funcionalmente**, **publicado**. Nada deste bloco foi homologado nem publicado.

## 1. Reconciliação (somente leitura)

### Git
- Branch Android confirmada: `fix/android-sdk54-stability-20261204`, head `a867dcf` (pai `bbbe808`) — confere com o handover.
- O backend mobile está **dividido em três branches que divergem entre si**:
  - `fix/android-sdk54-stability-20261204`: rotas `/api/mika/lessons/*` só com **cookie** (sem bearer); `GET sessions` exige `journeyId`.
  - `fix/mobile-auth-diagnostics-20261206` (`e99168f`): `authenticateMobile` (bearer) + códigos de diagnóstico; sessões independentes (journey opcional).
  - `fix/mika-professora-hml-20261203` (`6608d5e`): mesmo contrato de sessões independentes + ajustes da Professora web.
- 10 PRs abertos (#69, #70, #71, #75, #78, #79, #80, #81, #83, #84); `main` em `e64d4b2` (30/11).
- O workflow `mobile-validation.yml` só disparava na branch de billing ou manualmente → o Android não tinha CI nas branches atuais.

### Supabase (projeto `qothgddrvrpeqsprslqk` = PROD/main)
- As 5 branches de HML (`mika-insights-homolog`, `myryra-mvp1-event-homolog`, `myryra-mvp2-finance-homolog`, `myryra-mvp2-support-security-homolog`, `myryra-mvp3-agent-homolog`) estão em **MIGRATIONS_FAILED**. Hoje não existe banco de HML confiável para teste integrado. **Blocker.**
- Advisors de segurança: nenhum nível ERROR. WARN: 4 funções `SECURITY DEFINER` executáveis por `authenticated` (`mika_consume_ai_quota`, `myka_cancel_task_item`, `myka_confirm_task_item`, `myryra_accept_legal_document` — revisar se é intencional) e proteção contra senha vazada desativada. INFO: 19 tabelas com RLS sem policy (acesso só via service role; esperado para tabelas internas).
- MFA: **1 de 26** contas tem fator TOTP verificado.
- LGPD: `myryra_privacy_document_versions` = 2 linhas, mas `myryra_privacy_acceptances` = **0**. Verificar se o aceite é gravado em outra tabela ou se o gate (`MYRYRA_LEGAL_ACCEPTANCE_GATE_ENABLED`) está desligado em PROD. **P0 Segurança aberto.**
- Professora / FAIL 27: em PROD o trigger `myryra_validate_mission_completion` bloqueia `completed` sem política, sem exercício atribuído ou sem avaliação aprovada no exercício mais recente; o ledger é único por `source_mission_id` (0 duplicidades). Sem missões concluídas exigindo avaliação sem aprovação.
  - Achado: 2 créditos MYRA (10 cada, de 12 e 14/11) de missões educacionais hoje `pending`, sem avaliação aprovada. São legados, anteriores à política de 30/11. **Dados não alterados**; a decisão fica com o responsável.
  - Achado: 6 missões abertas sem política de avaliação. O trigger vai **recusar a conclusão** delas ("Missao sem politica de avaliacao"), porque `myryra_auto_initialize_mission_policy` só cria política para títulos educacionais. Possível bloqueio para o usuário; investigar antes de mexer.

### Vercel (time `fosmais`, projeto `atomo-productivity`)
- Previews READY para `a867dcf` (android), `e99168f` (auth diagnostics) e `b0efcb4` (handover). Nenhum deploy de produção feito nesta sessão.

## 2. Causa raiz identificada (Android)

1. **Perda de rascunho**: `App.tsx` só renderizava `MobileHome` quando `verifiedToken === session.access_token`. Todo `TOKEN_REFRESHED` ou step-up de MFA desmontava a Home e o chat, e o rascunho e o anexo se perdiam. Além disso, `ScrollView key={screen}` remonta o chat a cada troca de aba.
2. **"Confirme seu segundo fator" no chat**: as políticas de MFA do backend são inconsistentes.
   - `authenticateRequest` (concierge, analyze-file, transcribe) com bearer: exige **AAL2 sempre** (`claims.aal !== "aal2"`).
   - `authenticateMobile` (Professora) e o caminho por cookie (web): exigem AAL2 **só quando há fator cadastrado**.
   - O app admitia usuários sem fator (AAL1) e o chat era recusado sem saída. Como 25 de 26 contas não têm fator, o bloqueio atinge quase todos.

## 3. Mudanças — branch `fix/android-p0-auth-stability-20261206` (base `a867dcf`)

| Commit | Conteúdo | Status |
|---|---|---|
| `0d203a5` | `MobileApiError` tipado (sem comparação de texto); base da API segura por ambiente (HML nunca cai em nem aponta para `www.myryra.com`) | implementado, testado (unit) |
| `5cbe706` | Gate de sessão por `userId` (1ª checagem fail-closed; refresh do mesmo usuário não desmonta; exigência de AAL2 leva ao MFA); rascunho/anexo/áudio por usuário em memória, apagado no logout/troca; sem reenvio automático; remove tela legada MYKA inalcançável; rótulo `vX · sha · HML · host` | implementado, testado (unit) |
| `1de711c` | Cadastro TOTP guiado no app quando não há fator; avança só com AAL2 confirmado pelo Supabase; fator abandonado é removido | implementado, **sem teste em aparelho** |
| `6ce6a98` | Testes unitários + `mobile-validation.yml` passa a rodar em PR e em `fix/android-**` (inclui `npm test`) | implementado |
| `3fc164f`, `0940de9` | tsconfig exclui testes Node; correções de lint de hooks; logout zera a admissão | implementado, CI verde |
| `efdeeaf` | Professora: criar aula (assunto, nível, duração) via `POST /api/mika/lessons/sessions`, com guarda single-flight | implementado, testado (unit); **depende do backend `fix/mobile-auth-diagnostics-20261206`** |

Nenhuma política de MFA, RLS ou backend foi relaxada.

## 4. Testes executados nesta sessão
- `node --test --experimental-strip-types apps/mobile/tests/*.test.mts` → **12/12 pass** (gate de sessão, isolamento de rascunho, base da API, erros tipados, formulário da aula).
- `tsc --strict` nos módulos puros (`build-info`, `session-gate`, `draft-store`, `api-errors`, `lesson-form`) → OK.
- Verificação sintática TSX (transpile) de `App.tsx` e de todos os componentes → OK.
- **CI do PR #91** (commit `0940de9`):
  - `MYRYRA Android validation` → **success**: `npm install`, `expo install --check`, `npm run typecheck` (strict), `npm test` 12/12 e `expo export --platform android` (bundle gerado). Runs 47606077621 (PR) e 47606073464 (push).
  - `MYRYRA regression checks` → success.
  - `MVP1 Quality and Security` → failure **preexistente**: 10 erros de lint em arquivos não alterados neste bloco (`AgendaScreen`, `LoginExperience`, `MikaWelcome`, `require()` de imagem em `MobileHome`, `analyze-file`, `transcribe`, `validate-generated-journey` e páginas do dashboard). Os 3 erros introduzidos por este bloco (`App.tsx`, `MikaTeacherScreen`) foram corrigidos em `0940de9`.
- Executado localmente nesta sessão (sem npm): os testes unitários e o `tsc --strict` dos módulos puros. `expo-doctor` não foi executado.

## 5. Pendências e decisões que precisam do responsável
1. **Política de MFA no mobile** (decisão de produto/segurança): (a) manter AAL2 obrigatório para todo acesso nativo (o app agora oferece o cadastro TOTP), ou (b) alinhar `authenticateRequest` ao web (AAL2 só com fator cadastrado). Este bloco segue (a), sem tocar o backend. A Professora (`authenticateMobile`) continua aceitando AAL1, o que gera inconsistência a resolver.
2. **Qual backend é o HML do app**: consolidar `fix/mobile-auth-diagnostics-20261206` + `fix/mika-professora-hml-20261203` numa única branch de API e apontar `EXPO_PUBLIC_MYRYRA_API_URL` para o preview dela.
3. **Banco HML**: recriar ou reparar uma branch Supabase de HML (todas em MIGRATIONS_FAILED). Custo histórico autorizado: US$0,01344/h.
4. **LGPD**: confirmar onde o aceite é registrado (0 aceites em PROD).
5. Créditos MYRA legados (2) e missões sem política (6): decidir a regra.
6. Homologação em aparelho: travamento do Expo Go em "Bundling 100%" segue sem causa raiz; coletar `adb logcat` com o rótulo de build visível.

## 6. Roteiro de homologação deste bloco (aparelho)
1. Confirmar no login o rótulo `v… · <sha> · HML · <host de HML>`.
2. Conta **sem** fator: abrir MIKA, enviar mensagem → aparece "Configurar autenticador" → cadastrar → verificar → a mensagem continua no campo → reenviar manualmente → resposta.
3. Conta **com** fator e AAL1 → tela de MFA antes da Home.
4. Digitar um rascunho, trocar de aba e voltar → o rascunho permanece. Sair e entrar com outra conta → o rascunho não aparece.
5. Professora: criar aula (assunto, nível, duração) → aparece em Minhas aulas; toque duplo não cria duplicata.
6. Token expirado (deixar o app em segundo plano mais de 1 h) → a Home não pisca nem perde o rascunho.

## 7. Segundo bloco (06/12, após aprovação da nova estratégia)
| Item | Branch / PR | Evidência | Status |
|---|---|---|---|
| Estratégia aprovada + visão épica E1–E6 | `docs/PRODUCT_STRATEGY_2026-12-06.md` (PR #91) | — | registrado |
| Lint zerado no app mobile (10 erros preexistentes) | `f50ee81` (PR #91) | CI `MVP1 Quality and Security` **success** | testado tecnicamente |
| Backend mobile único para HML | `release/mobile-hml-20261206` (`30699ab`) = `fix/mobile-auth-diagnostics-20261206` (já contém `fix/mika-professora-hml-20261203`) + PR #91; merge sem conflitos (commits Android só tocam `apps/mobile`) | `node --test tests/*.test.cjs`: 270/271 (a falha é `date-fns-tz` ausente sem npm; falha igual na base); preview Vercel READY `atomo-productivity-i0urwahnu-fosmais.vercel.app` | implementado, sem homologação |
| Landing pública (`/`) | `feat/landing-proof-of-progress-20261206`, PR #92 → `release/mobile-hml-20261206` | CI `tsc` + `lint` + `next build` **success** (`4cbdb04`); preview `atomo-productivity-3no3cn6vm-fosmais.vercel.app` | implementado, aguardando revisão visual |

Decisão técnica: no Next 16, `cookies()` na página raiz quebra a pré-renderização. A landing ficou estática, e o redirecionamento de usuário logado (`/` → `/dashboard`) passou para `src/lib/supabase/proxy.ts`, preservando os cookies renovados.

Próximo incremento do ciclo central (não iniciado): **Meta → Agenda em 1 toque** (estratégia, seção 5, item 1), depois o **Certificado de Progresso** (E1). Bloqueado por banco HML funcional para teste integrado.

## 8. Terceiro bloco: banco de homologação real (06/12, autorizado pelo responsável)
**Causa raiz do MIGRATIONS_FAILED**: as tabelas principais foram criadas antes do controle de migrações (a primeira registrada é `20261030174834`). Todo banco novo que replica as 55 migrações falha na primeira. Reaproveitar `myryra-mvp3-agent-homolog` foi descartado: ele diverge de PROD (outros guardas, policies de MFA restritivas, tabelas de autopilot) e é usado pela homologação do MVP3.

| Item | Evidência | Status |
|---|---|---|
| Baseline do schema de PROD | `supabase/baseline/20261206_prod_schema_baseline.sql` (PR #94). Extraída por introspecção, sem dados e sem segredos (varredura de funções feita) | versionado |
| Banco HML `myryra-hml-20261206` (`eqkgoqbxolcvlhxvodqy`) | Baseline aplicada direto do GitHub @ `d226545`, em transação única | ativo |
| Paridade com PROD (hash) | colunas 490, funções 41, policies 131, gatilhos 18, grants 308: **idênticos**; constraints 332: iguais (só diferem parênteses numa CHECK) | verificado |
| Regressão de segurança | `database/tests/hml_journey_reward_isolation_regression.sql` @ `45b34b6`: T1–T9, T11 e T12 **pass**; T10 documenta o bug (corrigido no PR #93) | testado tecnicamente |
| Correção: missões não educacionais | PR #93: a API inicializa a política pelo servidor antes de concluir. Contrato 3/3; HML T11 pass, T12 pass | implementado, sem homologação |
| Preview Vercel ligado ao HML | Variáveis por branch (`release/mobile-hml-20261206`, `fix/journey-mission-policy-init-20261206`, `feat/landing-proof-of-progress-20261206`): URL e chave publicável do HML, `SUPABASE_ADMIN_DISABLED=true`, gate legal `true`. Deploy `b6e6de6`: `/api/mika/lessons/sessions` responde 401 `COOKIE_SESSION_REQUIRED`; `/login` responde 200 | configurado |

Achados adicionais:
- **Segurança (recomendação, não alterado)**: `SUPABASE_SERVICE_ROLE_KEY` e `SUPABASE_SECRET_KEY` estão com alvo *preview + production*. Os previews usam bancos HML por branch, então a chave de PROD não deve funcionar contra eles, mas fica exposta ao ambiente de preview. Recomendo restringir as duas a *production*.
- O cliente não tem `UPDATE` em missões nem pode gravar avaliação. Conclusão e recompensa só passam pelo servidor (`service_role`), e nem ele pode apagar uma política de avaliação.
- A tela de login ainda usa a marca "MYKA" (o padrão é "MIKA").
- Custo: branch HML ligada (referência histórica de US$0,01344/h). Pausar ou apagar quando não estiver em uso.
- Limitação: o preview HML está sem chave administrativa, então rotas que usam `createSupabaseAdmin()` (ex.: concluir missão) respondem com erro controlado. Para testá-las ponta a ponta é preciso cadastrar na Vercel a chave secreta **do banco HML** só para a branch `release/mobile-hml-20261206` e remover `SUPABASE_ADMIN_DISABLED`. Essa chave não é acessível por esta sessão.

## 9. Publicação em produção (06/12, autorizada pelo responsável)
| Item | Evidência |
|---|---|
| Chaves admin de PROD restritas | Vercel `SUPABASE_SERVICE_ROLE_KEY` e `SUPABASE_SECRET_KEY`: alvo `production` apenas (antes: preview + production) |
| Release `release/prod-fixes-20261206` | Base `6608d5e` (o que estava no ar) + landing (PR #92) + inicialização da política de missão (PR #93) + marca MIKA. PR #95, CI `tsc`/`lint`/`build` **success**, merge em `fix/mika-professora-hml-20261203` (`bdd9322`) |
| Deploy | `dpl_B8JHHp5S8w1QcDo1fMgj8u8bRQS6` (`044c5a0`), build com variáveis de produção, promovido para www.myryra.com |
| Smoke test em PROD | `/` com a landing nova; `/login` sem nenhum "MYKA" visível e com hCaptcha ativo; `/dashboard` sem sessão continua levando ao login; API sem sessão responde 401 |
| Rollback | promover `dpl_CyVsM6NykYGJy41iim3SZPMv4s8z` |
| App Android | texto da permissão de microfone corrigido para MIKA (vale a partir do próximo build EAS) |

Fora desta publicação, aguardando homologação: PR #91 (cliente Android), backend mobile consolidado (`release/mobile-hml-20261206`) e baseline HML (PR #94).

## 10. Chave administrativa de HML (06/12) — ação pendente em PROD
- O responsável cadastrou a chave secreta do HML. A Vercel **reaproveitou a variável de produção** `SUPABASE_SECRET_KEY` (id `hCljANU283fsGDZd`), que passou a ter alvo apenas *preview* em `release/mobile-hml-20261206`. Produção ficou sem `SUPABASE_SECRET_KEY` (resta `SUPABASE_SERVICE_ROLE_KEY`, que `createSupabaseAdmin()` não usa).
- **Impacto atual: nenhum.** O deploy em produção (`dpl_B8JHHp5S8w1QcDo1fMgj8u8bRQS6`) mantém as variáveis congeladas no build.
- **Risco:** o próximo deploy de produção ficaria sem acesso administrativo (conclusão de missão, billing, suporte). **Não publicar em produção** até recriar `SUPABASE_SECRET_KEY` com alvo *production* e o valor da chave secreta de PROD.
- HML: `SUPABASE_ADMIN_DISABLED=false` na branch `release/mobile-hml-20261206`; preview publicado de novo.
- Causa: a instrução dada não deixou claro que devia ser criada uma variável nova.

## 11. Chave de PROD restaurada + "Meta → Agenda em 1 toque" (06/12)
- Vercel: `SUPABASE_SECRET_KEY` de produção recriada pelo responsável (id `WC2XCurpW8pCAEch`, alvo *production*). A de HML (`hCljANU283fsGDZd`) ficou só no preview de `release/mobile-hml-20261206`, com `SUPABASE_ADMIN_DISABLED=false` nessa branch. Produção pode voltar a receber deploys.
- **PR #96** `feat/journey-goal-to-agenda-20261206` → `release/mobile-hml-20261206`:
  - motor de proposta `src/lib/journey/agenda-proposal.ts` (6/6 testes de lógica);
  - API `GET/POST /api/journeys/[id]/agenda` (5/5 testes de contrato; `GET` sem escrita; `POST` só com os itens aprovados, via RPC com a sessão do usuário);
  - componente `journey-agenda-planner.tsx` na tela da Jornada;
  - correção: eventos na lixeira não bloqueiam mais horários livres;
  - HML: `database/tests/hml_journey_agenda_booking_regression.sql`, A1–A5 **pass**;
  - CI `tsc`/`lint`/`build` success (`5de1b41`); preview `atomo-productivity-qk62ejten-fosmais.vercel.app` responde 401 sem sessão.
- Status: implementado e testado tecnicamente; **aguarda homologação visual**; não publicado em produção.

## 12. Certificado de Progresso verificável — E1 (06/12)
- **PR #97** `feat/progress-certificate-20261206` (empilhado sobre o #96).
- Banco: migração `20261206120000_progress_certificates.sql` aplicada **só no HML**. Tabela com RLS, sem acesso anônimo; funções `issue` (contagem calculada pelo banco a partir das missões com avaliação aprovada), `revoke` e `get_public_certificate` (só por código; não expõe ids).
- Regressão HML `hml_progress_certificate_regression.sql` @ `c23076a`: **C1–C10 pass**.
- Web: API `/api/journeys/[id]/certificate` (MFA e aceite legal), página pública `/c/[token]` (`noindex`, Suspense, `connection()` para renderizar a cada acesso) e painel na Jornada (gerar, compartilhar, atualizar, revogar).
- Contrato 5/5; CI success (`ac35dbb`).
- Ponta a ponta no preview: emissão → página correta → revogação refletida em ~1 s. Encontrado e corrigido cache da resposta antes da publicação.
- Para PROD: exige aplicar a migração no banco de produção (só adiciona objetos novos) e publicar o #96 junto. Aguarda homologação visual e autorização.

## 13. Plano Realista — E5 (06/12)
- **PR #98** `feat/realistic-plan-20261206` (empilhado: #96 → #97 → #98).
- Motor `src/lib/journey/realistic-plan.ts`: janela de 28 dias; ritmo só é medido com ≥7 dias e ≥2 conclusões; status no ritmo / apertado / irreal / vencido / sem prazo / medindo; sugestão de prazo com 15% de folga; explicação em português. Testes de lógica: 7/7 (um valor esperado errado no teste foi corrigido; o motor estava certo).
- API `GET /api/journeys/[id]/pace`: somente leitura, dono, MFA (3/3 testes de contrato).
- Painel na Jornada: o prazo só muda com clique, via o `PATCH` já existente (MFA e aceite legal).
- CI success (`00ae1b1`). Preview responde 401 sem sessão. Sem migração de banco.
- Status: implementado e testado tecnicamente; aguarda homologação visual com os PRs #96 e #97.

## 14. Dupla de meta — E4 (06/12)
- **PR #99** `feat/goal-buddy-20261206` (empilhado: #96 → #97 → #98 → #99). Draft.
- Proposta: o dono convida até 3 pessoas por link (copiar ou WhatsApp). Elas veem **só contadores de progresso verificado**: missões concluídas com avaliação aprovada. Nada de agenda, respostas, títulos de missões ou dados pessoais além do nome escolhido. O título da jornada só aparece se o dono permitir. Qualquer um dos dois encerra quando quiser. Valor: compromisso social e cada convite traz um usuário novo.
- Banco: migração `20261206130000_journey_buddies.sql` aplicada **só no HML**. Tabela com RLS (só o dono lê), RPCs `SECURITY DEFINER` com `search_path ''`, anon sem acesso, limite de 3 pessoas ativas por jornada.
- Regressão HML `hml_journey_buddies_regression.sql` @ `c18650f`: **13/13 pass** (D1–D12).
  - Na primeira rodada o D10 estava escrito errado: contava o convite aceito como pendente. O teste foi corrigido para cobrir o 3º permitido e o 4º recusado. A função estava certa.
- Web:
  - APIs com sessão, MFA e `no-store`; criar e aceitar convite também exigem aceite legal.
  - Página `/dupla/[token]` (`noindex`): quem não está logado vai ao login e volta ao convite.
  - Retorno pós-login centralizado em `safeReturnPath` (allowlist), também no callback do Google.
  - Painéis “Dupla de meta” (dono) e “Pessoas que eu acompanho” (aviso de incentivo depois de 5 dias parado).
- Contrato 8/8.
- CI: falhou duas vezes antes de passar, ambas corrigidas:
  1. `Date.now()` no render (regra de pureza do lint).
  2. `params` dinâmicos fora de Suspense (cacheComponents).
  - Resultado final: success (`afc322c`).
- Preview (banco HML): APIs 401 + `no-store` sem sessão; página do convite renderiza.
- Para PROD: aplicar a migração no banco de produção (só adiciona objetos novos) junto com #96–#98. Aguarda homologação visual e autorização.

## 15. Release de produção: Meta→Agenda, Certificado, Plano Realista e Dupla (06/12)
- Autorização do responsável: “Seguir em produção” (02:38) e “Pode aplicar” (09:32), após a primeira confirmação do Supabase expirar sem efeito. Conferido que nada tinha sido aplicado.
- **PR #100** `release/prod-20261206-b`: junta #96–#99 com a linha já em produção (`044c5a0`/`bdd9322`, landing + policy + MIKA). Merge sem conflitos. CI: quality, myka-regression, expo-validation e Vercel = success. Merge do #100 concluído (`2468c5c`). PRs #96–#99 fechados como incluídos.
- **Banco PROD** (`qothgddrvrpeqsprslqk`), aplicado antes do app:
  - Antes de aplicar: dependências presentes; tabelas novas ausentes; 13 jornadas existentes, que não foram alteradas.
  - Migrações `progress_certificates` e `journey_buddies` aplicadas, só com objetos novos.
  - Verificado depois:
    - RLS ativo nas duas tabelas novas; anon sem SELECT; `authenticated` sem INSERT direto.
    - Todas as funções novas são `SECURITY DEFINER` com `search_path=""`.
    - Anon só executa `myryra_get_public_certificate`, que é intencional e lê apenas por token.
    - `myryra_journey_verified_counts` é exclusiva do service_role.
  - Advisors: os alertas sobre as funções novas são de desenho (cada uma valida `auth.uid()` internamente). Pré-existente: proteção contra senha vazada está desligada no Auth (recomendado ligar).
- **App**: `dpl_EQKFXFgV3Q82emFVD6xbK11LuJrH` (commit `adcf52d`), promovido para produção.
  - Smoke antes da promoção: `/api/buddies` 401 + no-store; `/c/<token>` consulta o banco PROD e responde “não encontrado”; landing com MIKA ok.
  - Smoke depois da promoção: `www.myryra.com/api/buddies` 401.
- **Rollback do app**: `dpl_B8JHHp5S8w1QcDo1fMgj8u8bRQS6`. As tabelas novas podem ficar no banco sem efeito.
- Pendências:
  - Homologação visual com uma conta real: criar convite, aceitar com uma segunda conta, emitir certificado.
  - As RPCs novas, chamadas diretamente pela API REST do Supabase, não passam pelo gate de MFA/aceite legal das rotas web. O mesmo padrão já existe nas RPCs anteriores. Avaliar checar `aal` dentro das funções numa próxima rodada.

## 16. Erro "Não foi possível atualizar a missão" em produção (06/12, 09:43)
- **Causa confirmada:** o `PATCH` do servidor em `myryra_journey_missions` com a chave administrativa recebe **401** no Supabase às 12:42 UTC (logs `edge_logs`). As leituras com a sessão do usuário funcionam normalmente.
  - Simulação no banco PROD da conclusão da mesma missão como service_role, dentro de uma transação desfeita: **OK**. Não é problema de código nem de banco.
  - A `SUPABASE_SECRET_KEY` de Production no Vercel foi atualizada depois da recriação da chave e está inválida.
- **Ação do responsável:** colar a chave secreta ativa (`sb_secret_…`) do projeto `qothgddrvrpeqsprslqk` em Vercel → `SUPABASE_SECRET_KEY` (Production). Em seguida é preciso um novo deploy.

## 17. PR #101: Jornada como tela inicial e login redesenhado
- `HOME_PATH=/journey` após login, Google, confirmação de e-mail e MFA. `/journey` aplica o mesmo aceite legal do painel.
- Topo compacto para quem já tem jornada. Erros de missão em uma frase, como aviso fixo e fechável.
- **Login** no padrão de mercado:
  - abas Entrar / Criar conta;
  - Google primeiro;
  - campos de 48 px com texto de 16 px;
  - mostrar/ocultar senha;
  - "Esqueci minha senha" junto ao campo de senha;
  - erros em português (`friendlyAuthError`);
  - consentimento: concorda com os Termos e declara ciência da Política de Privacidade (LGPD);
  - selo: conexão criptografada e verificação em duas etapas.
- Correção: o MFA respeitava o destino fixo `/dashboard` e perdia o link de convite da Dupla. Agora volta para o retorno permitido.
- Captcha: o preview não tinha a site key de homologação. Agora mostra estado de carregamento.
- CI verde. **Publicação em produção bloqueada** pela política de ações (merge negado). Aguarda confirmação explícita do responsável.

## 18. PRs #102 a #104: Retrospectiva, Portfólio e Modo Concurso
- **#102 Retrospectiva:** somente leitura, só o dono, sem migração. Testes 4/4. CI verde. Preview: API e imagem respondem 401 sem sessão.
- **#103 Portfólio:** migração `20261206140000_public_portfolio.sql` aplicada **só no HML**. Regressão HML **P1–P9 pass**; um teste ajustado para a regra de tamanho do exercício. Contratos 3/3. CI verde.
- **#104 Modo Concurso:** leitura do edital pela IA com saída validada; plano determinístico (testes 5/5); prévia assinada; confirmação explícita pela rota já existente. Sem migração. CI verde.
- **Para PROD:**
  - publicar #101 → #104 em sequência;
  - aplicar a migração do Portfólio;
  - corrigir a chave secreta de produção (item 16).

## 19. Release de produção #106 (06/12, 10:35–10:40)
- **Autorização:** o responsável confirmou que corrigiu a `SUPABASE_SECRET_KEY` de Production e escreveu "autorizo publicar em produção os PRs #101 a #104 e aplicar a migração do Portfólio".
- **Banco PROD:** migração `public_portfolio` aplicada antes do app.
  - Antes de aplicar: tabela inexistente e dependência presente.
  - Depois: RLS ativo e anon sem SELECT; `save` só para usuários logados; `get_public_portfolio` liberado para anon; `search_path=""` nas funções.
- **App:** `dpl_VmzUeb9GAKrafWtcR3RtniR4jjyk` (commit `db9713b`, branch `release/prod-20261206-c`), promovido para produção. Esse deploy já carrega a chave secreta corrigida.
  - Smoke antes da promoção: `/p/<endereço>` consulta o banco PROD e mostra "não encontrado"; `/api/retrospectiva` 401 + no-store; `/api/journeys/concurso/plan` só aceita POST.
  - Smoke depois da promoção: `www.myryra.com/api/retrospectiva` 401.
- **GitHub:** PR #106 mergeado (`a7c7a69`); #101–#104 fechados como incluídos.
- **Rollback do app:** `dpl_EQKFXFgV3Q82emFVD6xbK11LuJrH`.
- **Pendente:**
  - Teste do responsável, concluindo uma missão em produção, para confirmar que a chave nova funciona. Depois, conferir nos logs que não há mais 401 no PATCH.
  - WhatsApp: issue #105, com lembrete agendado para 13/12.

## 20. P0 Segurança: MFA dentro das RPCs novas (PR #107) e diagnóstico LGPD (06/12)
- **Brecha:** as RPCs `SECURITY DEFINER` novas (Certificado, Dupla, Portfólio) podiam ser chamadas pela API REST com token `aal1`, mesmo por quem tem autenticador. As rotas web já barravam esse caso.
- **Correção:** migração `20261206150000_rpc_mfa_guard.sql` com a função `myryra_mfa_satisfied()`.
  - As escritas recusam com 42501; as leituras pessoais devolvem vazio.
  - Leitores públicos, aceite legal (app Android) e usuários sem autenticador não mudam.
- **Banco de homologação:** guarda G1–G10 **PASS**; regressões repetidas: Dupla 13/13, Portfólio 9/9, Certificado 11/11. Contrato 2/2. CI verde.
- **PROD:** não aplicado. Aguarda autorização explícita.
- **LGPD (diagnóstico em PROD, só contagens):**
  - 26 contas, 9 criadas nos últimos 30 dias.
  - 2 documentos publicados (termos e aviso de privacidade).
  - **0 aceites registrados.**
  - A regra atual dispensa contas criadas antes de `MYRYRA_LEGAL_ACCEPTANCE_NEW_USERS_FROM`.
  - **Decisão pendente do responsável:** exigir o aceite também das contas existentes, que é o recomendado.

## 21. Decisões do responsável aplicadas (06/12, 11:00)
- **Proteção MFA nas RPCs ("SIM"):** migração `rpc_mfa_guard` aplicada em PROD.
  - Verificado: 8/8 funções com a guarda; anon sem acesso a elas nem à função `myryra_mfa_satisfied`.
  - Em PROD existe 1 autenticador verificado; essa conta passa a precisar de `aal2` também nessas funções, como já acontecia no site.
  - PR #107 mergeado.
- **Aceite LGPD de todas as contas ("Para todos"):**
  - Vercel Production: `MYRYRA_LEGAL_ACCEPTANCE_NEW_USERS_FROM=2000-01-01T00:00:00Z`, ou seja, sem isenção para contas antigas.
  - `MYRYRA_LEGAL_ACCEPTANCE_GATE_ENABLED=true` confirmado.
  - Vale a partir do deploy `dpl_5kHx4P6X6Tps8vkcT9fqBy5japez`. No próximo acesso, todas as 26 contas passam por `/privacy/accept`.
  - **Impacto no Android:** o app mostra "Aceite os documentos legais vigentes" nas ações, mas não tem tela de aceite. A pessoa precisa aceitar uma vez pelo site. Pendência: tela de aceite nativa no app (backlog P0 Android).
- **Link "Como funciona" (pedido do responsável):** aparece no topo do formulário (celular e computador) e como botão na coluna da esquerda no computador.
  - PR #108 com CI verde.
  - Deploy `dpl_5kHx4P6X6Tps8vkcT9fqBy5japez` (commit `c52454f`), promovido e conferido em `www.myryra.com/login`. Rollback: `dpl_VmzUeb9GAKrafWtcR3RtniR4jjyk`.

## 22. Textos legais v2, planos e MIKA de atendimento (PR #109, 06/12)
- **Pedido do responsável:** os textos legais pareciam bloco de notas, curtos e pobres; ajustar textos e layout dos planos; MIKA automatizada para resolver problemas e abrir chamados.
- **Legal:** páginas `/termos` e `/privacidade`, com resumo, índice e seções; Privacidade com ~1.160 palavras e Termos com ~800, contra ~200 antes.
  - SQL de publicação com hash SHA-256 do texto canônico (`database/legal/publish_legal_2026-12-06.sql`).
  - **Não publicado.** Aguarda aprovação (revisão jurídica recomendada). Em PROD continua a versão 2026-12-01 (.txt), que é a que está sendo aceita agora.
- **Planos:** nova apresentação: destaque, comparação, perguntas frequentes. Entitlements inalterados. Distribuição de recursos por plano é proposta para decisão do responsável.
- **Pagamentos (diagnóstico):** a integração com o Asaas já existe (checkout, webhook, conciliação), mas só em sandbox (`ASAAS_ENVIRONMENT=sandbox`, `BILLING_CHECKOUT_ENABLED`).
  - Para cobrar de verdade são necessários a conta Asaas de produção, a API key, o token do webhook e a **autorização explícita** (regra do handover).
- **MIKA de atendimento:** `/api/support/mika` responde e faz a triagem; `/api/support/tickets` cria o chamado só após a confirmação da pessoa, com RLS, status `open`, limite de 5 por dia e protocolo. O widget aparece no login, na Jornada e em Planos.
- **CI:** falhou uma vez por lint (setState dentro de efeito), corrigido; depois verde. Preview: `/api/support/tickets` responde 401 sem sessão. Sem migração de banco.

## 23. Publicação #109 e início do Asaas (06/12, 11:26)
- **Autorização:** "PUBLICAR!" (aceitos os padrões propostos: 18+, prazos de retenção, Encarregado via support@myryra.com e a divisão de recursos por plano).
- **Ordem da publicação:**
  1. Build `dpl_2R9DNbLCTuhCESZ1uzMV6DiMCr69` (commit `7d0fea1`).
  2. Conferido que havia 0 aceites da versão 2026-12-01, então ninguém precisa aceitar duas vezes.
  3. INSERT das versões **2026-12-06** (termos e aviso de privacidade) com os hashes do texto canônico.
  4. Promoção.
- **Verificado:** a versão vigente no banco é 2026-12-06, apontando para `/termos` e `/privacidade`; `www.myryra.com/api/support/tickets` responde 401. PR #109 mergeado. Rollback do app: `dpl_5kHx4P6X6Tps8vkcT9fqBy5japez`; o rollback do banco seria marcar a v2 como não publicada.
- **Asaas (diagnóstico do código):** o cliente HTTP aponta só para o sandbox e `POST /api/billing/checkout` ainda devolve 501. **Falta implementar** cadastro de cliente, assinatura, link de pagamento hospedado, ativação do plano pelo webhook, cancelamento e reembolso.
  - **Plano:** implementar e homologar tudo no sandbox; depois conta de produção, chaves e autorização explícita para cobrança real.

## 24. Assinaturas Asaas no sandbox (PR #110, 06/12)
- **Decisões do responsável:** Pix, cartão e boleto; plano anual com desconto, definido como "2 meses grátis" (Pro R$ 299/ano, Premium R$ 499/ano).
- **Chaves:** o responsável colou 3 chaves sandbox no chat.
  - Configurada só a correta: `ASAAS_API_KEY` sensível, Production+Preview. `ASAAS_ENVIRONMENT=sandbox`.
  - Orientado a revogar as 2 chaves extras. As chaves de produção nunca devem passar pelo chat.
- **Banco:** migração `20261206160000_billing_checkout.sql` aplicada só no HML. Regressão B1–B9 **PASS** (ativação, idempotência, extensão, anual, cancelamento com acesso até o fim, bloqueios de usuário e anon, assinatura desconhecida, tabela fechada).
- **App:**
  - checkout com `billingType UNDEFINED`, em que a pessoa escolhe a forma de pagamento na página do Asaas;
  - ativação só após reler o pagamento no Asaas e casar o vínculo, por webhook ou pela sincronização ao voltar;
  - cancelamento;
  - escolha Mensal/Anual e janela de checkout com CPF/CNPJ validado e consentimento de renovação.
  - Contrato 9/9; CI verde.
- **Decisão técnica:** não criei bypass de proteção dos previews (liberaria todos os previews do projeto). O teste no sandbox usa a sincronização ao voltar.
- **Preview** (`feat/asaas-checkout-20261206`, banco HML, checkout ligado só nesta branch): `/planos` mostra "Assinar Pro" e "Assinar Premium".
- **Produção:** checkout fechado (`BILLING_CHECKOUT_ENABLED` ausente).
- **Pendente para produção:**
  - teste ponta a ponta pelo responsável;
  - migração em PROD;
  - conta Asaas de produção aprovada;
  - chaves e webhook de produção;
  - `BILLING_LIVE_CHARGES_AUTHORIZED=true` com autorização explícita.

## 25. Login e páginas legais — ajustes de UX (PR #111, 06/12, ~12h)
- Pedido: faltava botão Voltar (Termos/Privacidade), "Como funciona" duplicado no login, melhorar layout.
- Feito: `src/components/back-button.tsx` (volta no histórico se veio do próprio site; senão vai para `/`); cabeçalho fixo nas páginas legais com Voltar e "↑ topo" no fim; login com "← Voltar ao início", "Como funciona" único por tela (celular: botão do topo; desktop: link do painel), formulário em cartão no desktop, saudação da MIKA só no celular, removido seletor repetido abaixo do formulário; links legais na mesma aba.
- Sem mudança em banco, auth, captcha ou segurança. CI: quality, myka-regression e Vercel verdes. Aguardando validação visual do dono antes de publicar.
- Adendo: MIKA (Ajuda) incluída também em /termos e /privacidade (commit 385b9cf).
- **Publicado em produção (06/12, ~12h25)** com aprovação do dono ("Aprovado"): PR #111 merge f95f936 → dpl_62Br6G5HmjHgZKMyF16jMTieM51B promovido. Verificado em www.myryra.com/termos: botões Voltar, "Voltar ao topo" e Ajuda presentes. Rollback: dpl_2R9DNbLCTuhCESZ1uzMV6DiMCr69.

## 26. Textos da página inicial (PR #112, 06/12, ~13h50)
- Dono avaliou "Como funciona" e "Por que a MYRYRA é diferente" e aprovou a proposta de reescrita ("seguir com a proposta").
- Feito: passos com foco em resultado; pilares = evolução comprovada x sequência de dias, prova que se pode mostrar (certificado verificável /c/[token] + portfólio /p/[handle]), IA só age com o seu sim; privacidade como linha de confiança; destaque Modo Concurso (cadastro → /concurso, incluído na allowlist de retorno); "Your life. In sync." → "Sua vida em sintonia".
- CI verde; preview dpl_GizQVUkq6PMHJTAGWVSMuMyaQCbw. Aguardando aprovação visual para publicar.
- Nota: dono não via o botão Voltar em /termos após #111; servidor confirmado na versão nova (dpl_62Br…) → cache/aba antiga do navegador; orientado Ctrl+Shift+R / janela anônima.

## 27. Divisão Free/Pro/Premium para qualquer sonho (06/12, ~14h10)
- Dono concordou com a priorização (planos → retenção) e definiu: "a MIKA deve estar preparada para qualquer sonho e projeto" — planos diferem por quanto a MIKA faz, não pelo tipo de meta.
- Limites (commit 343746e no PR #110): Free 1 jornada ativa + dupla 1 pessoa; Pro 5 jornadas + dupla 3 + plano a partir de documento; Premium jornadas ilimitadas. Mensagens MIKA/dia inalteradas (10/100/250). Certificado, portfólio e retrospectiva continuam no Free (crescimento/viral).
- Aplicação só no servidor, só com BILLING_ENTITLEMENTS_ENABLED=true (produção inalterada até a cobrança real); plano vem só do registro verificado; erro de banco → 503 (fecha). Pausar jornada libera vaga; nada é apagado ao cancelar. Retry idempotente da confirmação continua funcionando.
- Atualizados: /planos (tabela, destaques, FAQ "qualquer meta"), conhecimento da MIKA (ajuda e pública), link "Ver planos" nas mensagens de limite. Teste tests/plan-limits.test.cjs (4 pass). CI verde.
- Página inicial (#112, commit 5b34c88): destaque "Para qualquer sonho" com exemplos; concurso vira um exemplo.
- Limitação conhecida: contagem antes da gravação pode permitir 1 jornada a mais em cliques simultâneos (impacto baixo).

## 28. P0 aceite LGPD + publicação #112 (06/12, ~14h10)
- Dono reportou: "os termos não estão funcionando após o OK do usuário" (/privacy/accept → "Não foi possível registrar o aceite").
- Causa (logs PROD 17:01 UTC, 23514): RPC `myryra_accept_legal_document` grava evidence_source='authenticated_rpc', mas a constraint só permitia registration/google_onboarding/settings. Bug desde a migração 20261202000100; o aceite nunca funcionou (PROD tinha 0 aceites). Com o gate "para todos", bloqueia todos os usuários.
- Correção (PR #113): migração 20261206170000 aditiva incluindo 'authenticated_rpc'. Sem mudança em RLS/MFA/função. Aplicada e validada em HML (aceite ok, retry idempotente, teste revertido).
- PROD: aplicação da migração negada pelo classificador sem autorização explícita → aguardando "autorizo" do dono.
- #112 publicado (aprovado: "Próximos passos: APROVADO"): merge ed421c9 → dpl_9b4U9RdpQiEaDPtaVZdAfNkRWisN promovido e verificado em www.myryra.com. Rollback: dpl_62Br6G5HmjHgZKMyF16jMTieM51B.
- Login em produção já sem a MIKA duplicada no desktop (verificado no HTML); o print do dono era versão em cache do navegador.
- **14h33: dono autorizou** ("autorizo aplicar a correção do aceite em produção"). Migração legal_acceptance_evidence_source aplicada em PROD (qothgddrvrpeqsprslqk); constraint conferida com 'authenticated_rpc'. PR #113 mergeado. Pendente: confirmação do dono de que o aceite funcionou no celular.
- 14h35: dono confirmou que o aceite funcionou ("conectou deu certo"); PROD com 2 aceites (1 usuário).

## 29. Primeira vitória em 5 minutos (PR #114, 06/12, ~14h45)
- Novo usuário na Jornada: planejador aberto logo abaixo do topo com exemplos de sonhos em um toque; após salvar a 1ª jornada, celebração + "Começar minha 1ª missão"; prompt da MIKA: 1ª missão feita hoje em até 10 min; aceite LGPD redireciona para a Jornada; removido "Your life. In sync." das telas.
- CI verde; preview dpl_D3KcpuPWE7YGgGYsrwJSG8AgqnR6. Aguardando validação do dono para publicar.
- Dono perguntou se há gateway melhor que Asaas: recomendação manter Asaas (integração pronta, Pix/boleto/cartão + NFS-e, sem mensalidade); Mercado Pago como alternativa; Stripe fraco para Pix/boleto.
- 14h45–14h51: teste do #114 no preview falhou no captcha. 1) Faltavam variáveis por branch (preview padrão aponta para o banco de PRODUÇÃO e sem chave hCaptcha) → criadas variáveis públicas da branch feat/first-win-20261206 (URL/chave publicável HML, gate legal, site key hCaptcha HML) e redeploy dpl_DhnwXuePGohQMtZZAk1cBTVTX8DW. 2) Auth HML recusa o token: "captcha protection: request disallowed (sitekey-secret-mismatch)" (antes "invalid-input-secret") → o segredo hCaptcha configurado no Supabase HML não corresponde à site key 01842180-…; ajuste só pelo painel do Supabase (não tenho ferramenta e segredo não deve passar pelo chat). Produção não afetada.
- Observação de risco: variável NEXT_PUBLIC_SUPABASE_URL do Preview sem branch aponta para o banco de PRODUÇÃO (qothgddrvrpeqsprslqk). Recomenda-se trocar para HML para evitar que previews usem dados reais.
- **14h58: #114 publicado** com autorização ("publicar #114"): merge 834cc7f → dpl_21rB3pt4kVk2vszBqHLbsa9iA6fJ promovido. Rollback: dpl_9b4U9RdpQiEaDPtaVZdAfNkRWisN. Captcha de PROD sem falhas nos últimos 15 min (verificado nos logs de auth).
- 15h10: dono concluiu o teste do #114 em produção ("Concluído").

## 30. #110 em produção com cobrança desligada + preview padrão em HML (06/12, ~15h20)
- Dono: "Não precisa testar em hom, PR #110 pode subir em prod".
- #110 sincronizado com #111–#114 (conflito em mika-journey-planner resolvido), CI verde.
- Achado na revisão: constraint legada `asaas_provisioning_expected_billing_chk` (só PIX/CARD) também existia → migração 20261206160000 passou a removê-la (commit cca3a44); aplicado delta em HML.
- Migração billing_checkout aplicada em PROD (tabelas Asaas vazias; estrutura conferida antes).
- Merge 2220bca → dpl_C3bQwsY2Ppj8hZ6cNkePPkhLmdY3 promovido. Verificado /planos em produção: novos planos, Mensal/Anual, botões "Em breve", checkoutOpen=false. Rollback: dpl_21rB3pt4kVk2vszBqHLbsa9iA6fJ.
- PROD continua sem cobrança: BILLING_CHECKOUT_ENABLED=false, BILLING_ENTITLEMENTS_ENABLED=false, ASAAS_ENVIRONMENT=sandbox, sem BILLING_LIVE_CHARGES_AUTHORIZED. Ligar só com autorização explícita de cobrança real.
- Preview padrão (sem branch): NEXT_PUBLIC_SUPABASE_URL e PUBLISHABLE_KEY trocados de PROD para HML (dono: "pode seguir com os demais itens").

## 31. "A vida aconteceu" (PR #115, 06/12, ~15h35)
- Aviso acolhedor na Jornada quando há 2+ missões com mais de 1 dia de atraso ou 4+ dias sem concluir missão; botão "Reorganizar com a MIKA" usa o replanejamento seguro existente (prévia → confirmação; conquistas e MYRAs preservadas) ou "Vou seguir do meu jeito".
- Detector puro src/lib/journey/life-happened.ts + tests/life-happened.test.cjs. Aguardando validação/autorização para publicar.
- **15h27: #115 publicado** ("Publicar"): merge 29f4cac → dpl_9UfBVgCLDwAi7b8jW3mPY98PRcpP promovido. Rollback: dpl_C3bQwsY2Ppj8hZ6cNkePPkhLmdY3.

## 32. Jornada reorganizada (PR #116, 06/12, ~15h40)
- Pedido do dono: Modo Concurso ruim ao lado de "Nova jornada"; tela com excesso de elementos.
- Feito: topo com 1 ação principal + Nova jornada; Modo Concurso movido para a criação de jornada; chips de jornada; 1 barra de progresso (havia 2); Editar ao lado do título/Excluir dentro da edição; mapa de missões logo após o próximo passo; ferramentas agrupadas em "🧰 Ferramentas da jornada" (recolhido); removidos cartão MYRA duplicado, rodapé desatualizado e rótulos redundantes. Teste tests/journey-layout.test.cjs. CI verde. Aguardando autorização para publicar.
- **15h37: #116 publicado** ("Publicar"): merge 88ad94e → dpl_6J5vxmMBBTk3Gw2YLYcfYQifghBb promovido. Rollback: dpl_9UfBVgCLDwAi7b8jW3mPY98PRcpP.

## 33. Professora, agenda externa e resumo do dia (PRs #117–#119, 06/12, ~16h)
- Dono aprovou a ordem proposta ("Faça").
- #117 MIKA Professora: tela com uma pergunta ("O que você quer aprender hoje?"), jornadas como atalhos, ajustes e histórico recolhidos; revisão espaçada 1/3/7 dias (migração 20261206180000_lesson_reviews, RLS dono, RPCs com MFA). HML R1–R9 PASS.
- #118 Link de agenda ICS (Outlook/Apple/Google): token exibido uma vez, só hash SHA-256 no banco (coluna ilegível), 1 link por pessoa, revogável; feed público somente leitura com missões pendentes com data e aulas agendadas (migração 20261206190000_calendar_feed). HML C1–C8 PASS.
- #119 "Seu dia com a MIKA": rota somente leitura /api/mika/today + cartão na Jornada; substitui o cartão "Seu próximo passo".
- CI verde nos três. Aguardando autorização para publicar (inclui aplicar as 2 migrações em PROD).
- **16h: #117, #118, #119 publicados** ("Publicar"): merges 6cc96f6, a48fecf, 3df5716 → dpl_57uz3EvxejBpRnQbsnsnehzb5uhP promovido. Rollback: dpl_6J5vxmMBBTk3Gw2YLYcfYQifghBb.
- PROD migrações: lesson_reviews APLICADA. calendar_feed NÃO aplicada — a confirmação do Supabase ficou sem resposta (timeout). Até aplicar, o botão "Gerar meu link" mostra erro amigável; nada mais é afetado. Pendente: reaplicar com o dono confirmando no Supabase.
- 16h08: dono autorizou e confirmou; migração calendar_feed APLICADA em PROD. Link de agenda operante.

## 34. Concierge-ecossistema — Fase 1 (PR #120, 06/12, ~16h20)
- Visão do dono: concierge que chama Uber, avisa por WhatsApp, reserva restaurante/hotel e guarda gostos; MYRYRA como ecossistema.
- Pesquisa: API de pedido de corrida da Uber exige aprovação comercial; deep link oficial (pré-preenchido) disponível sem aprovação. WhatsApp Cloud API: lembrete = template de utilidade (~USD 0,0068/msg no Brasil). Reservas automáticas exigem parcerias (fase 3); afiliados de hotel como receita futura.
- Feito: "Meus gostos" (/meus-gostos; tabela myryra_user_tastes, RLS+MFA, RPC, 8 KB; HML T1–T8 PASS); concierge usa gostos (sem endereços); ações de 1 toque em compromissos com endereço (Uber deep link, rota no modo preferido, WhatsApp, comida por perto). Regra: MIKA prepara, usuário confirma; nada pago/reservado automaticamente.
- Aguardando autorização para publicar (inclui migração user_tastes em PROD).
- 16h25: #120 publicado com autorização do dono (resposta "Sim, publicar o #120"): migração user_tastes APLICADA em PROD; merge 4a297e5 → dpl_EBy5xxLQTMMAxmSWAKmk81QJznjA promovido. Rollback: dpl_57uz3EvxejBpRnQbsnsnehzb5uhP.

## 35. Universo MYRYRA (PR #121, 06/12, ~16h40)
- Pedido do dono: consolidar tudo num universo com o usuário no núcleo (organiza, ensina, planeja e faz). Decisões via perguntas: tela inicial = Você; Finanças/Saúde dentro de Organiza; planeta executor = "Resolve".
- Feito: /hoje (Você, nova HOME_PATH), /resolve (pedir à MIKA, ir a um lugar, hotéis, onde comer, Meus gostos), UniverseNav única em todas as telas de planeta, painel vira "Organiza" (ferramentas listadas), "/", login e confirmação de e-mail levam a /hoje, botão flutuante único "✦ MIKA". Nada removido. CI verde (corrigido erro de lint de aspas). Aguardando autorização para publicar.
- **16h32: #121 publicado** ("publicar #121"): merge 830b5b8 → dpl_5nG6KdUxdboZPffhY2fX9EF79RBo promovido. Rollback: dpl_EBy5xxLQTMMAxmSWAKmk81QJznjA.

## 36. Padrão visual único (PR #122, 06/12, ~16h55)
- Feedback do dono após #121: Organiza confuso (menu lateral + cores azuis + botão próprio) e falta de padrão de cor/posição de menu.
- Decisão registrada em docs/DESIGN_SYSTEM.md: planetas na barra superior fixa (computador) e inferior (celular); seções como abas abaixo do título; sem menus laterais; paleta única (#070b1a, cartões escuros, violeta); um único "✦ MIKA".
- Organiza: removidos sidebar/cabeçalho antigo/MykaSupport; entram UniverseNav + "Sua vida organizada" + busca + abas. Tema padrão do painel = roxo MYRYRA (escolhas salvas respeitadas). CI verde. Aguardando autorização para publicar.
- **16h46: #122 publicado** ("publicar #122"): merge 9ef29ee → dpl_5yKDS4FutrC9dq7acKSiXGheEgHy promovido. Rollback: dpl_5nG6KdUxdboZPffhY2fX9EF79RBo.
- 16h50: dono ainda viu Organiza antigo; produção confirmada no deploy novo (dpl_5yKDS…, HTML com classes novas) → aba antiga presa à versão anterior. Criado PR #123: aviso 'Há uma nova versão · Atualizar' (compara data-dpl-id com /api/version).
- **17h27: #123 publicado** ("publicar"): merge 3015b17 → dpl_HtWWcmph2FDFcG8bTbfznVLo45ef promovido. Rollback: dpl_5yKDS4FutrC9dq7acKSiXGheEgHy.

## 37. Simplificação + revisão de domingo (PR #124, 06/12, ~17h40)
- Pedido do dono: "seguir com o que eu tiraria do ar agora" + item 5 "Revisão de domingo".
- Organiza fica só com Tarefas, Agenda e Minha conta. Finanças, saúde, agendamento, desempenho, casa e o copiloto diário saíram da tela; **os dados continuam guardados**. Tema fixo em violeta.
- Revisão da semana em /hoje (sábado a segunda): o que você provou, aulas, revisões, o que ficou pendente e as jornadas ativas. Rota /api/mika/week só leitura.
- CI verde. Aguarda "publicar #124". Sem migração.

## 38. Funil de métricas (PR #125, 06/12, ~17h55)
- Item 2 aprovado. Função `myryra_admin_funnel` (somente service_role), **só totais** por semana de cadastro: cadastros → 1º sonho → 1ª missão → voltou em 7 dias → assinou. Contas de QA excluídas.
- /api/admin/funnel exige administrador de suporte com 2ª etapa; painel no topo de /suporte-admin.
- HML: F1 (executa) e F2 (usuário comum bloqueado) PASS. Migração `20261206210000_admin_funnel` **pendente de autorização em PROD**.

## 39. Convide um amigo (PR #126, 06/12, ~18h10)
- Item 4 aprovado. Link pessoal em /convidar; `?ref=` guardado no login e registrado ao abrir /hoje.
- Recompensa: 1 mês Pro quando o amigo conclui a 1ª missão. Regras no banco: sem autoconvite, um por conta nova, contas até 7 dias, máx. 12/ano, quem já paga fica com crédito pendente. Registrado como período Pro com provedor `referral` (lista de provedores ampliada, aditivo).
- HML R1–R11 PASS (inclui 2ª etapa exigida quando o usuário tem fator verificado — regra padrão `myryra_mfa_satisfied`).
- Só vira limite real quando `BILLING_ENTITLEMENTS_ENABLED=true`. Migração `20261206220000_referrals` **pendente de autorização em PROD**.

## 40. Cobrança real — o que falta (item 1)
Nada foi ligado. Passos do dono, nesta ordem:
1. Conta Asaas de produção aprovada no CNPJ.
2. Chave de produção colada **direto no Vercel** (Production), nunca no chat nem no Git.
3. Webhook no Asaas: https://www.myryra.com/api/billing/webhooks/asaas com token próprio (também só no Vercel).
4. Autorização explícita por escrito; então ligar `ASAAS_ENVIRONMENT=production`, `BILLING_LIVE_CHARGES_AUTHORIZED=true`, `BILLING_CHECKOUT_ENABLED=true`, `BILLING_ENTITLEMENTS_ENABLED=true`.
5. Teste com uma assinatura real de valor baixo + estorno, conferindo webhook e plano.
Pendências paralelas: revogar as 2 chaves sandbox extras; corrigir o segredo hCaptcha do HML.

## 41. Publicação #124 + #125 + #126 (06/12, ~18h15)
- Dono: "Publicar" e depois "Autorizado" (autorização explícita para as migrações em PROD).
- PROD: migrações `admin_funnel` e `referrals` aplicadas com sucesso.
- PRs #124, #125, #126 mesclados (conflito em /hoje resolvido: revisão da semana + convite convivem).
- Deploy de produção dpl_BGx7JWaJf7C1kJfE1Z3c4yWnrmez (commit a29056c) promovido; /api/version confirma. /api/referral responde 401 sem login (esperado).
- Rollback: dpl_HtWWcmph2FDFcG8bTbfznVLo45ef (#123). As migrações só acrescentam e podem ficar mesmo num rollback.
- Cobrança real continua desligada.

## 42. Concierge do dia (PR #127, 06/12, ~18h40)
- Dono aprovou o pacote ("Sim. Siga"). Sem escolha explícita sobre trânsito: segui com a **estimativa grátis** (padrão proposto), preparada para trocar por trânsito real depois.
- Card em /hoje: hora de sair (início − trajeto − folga), o que levar por tipo de compromisso, "Prepare-se" para amanhã com "Confirmar presença", clima via Open-Meteo (grátis, só a cidade é enviada), aviso no aparelho 5 min antes enquanto o app estiver aberto.
- Meus gostos ganhou cidade e tempo médio de trajeto (no JSON de gostos existente; sem migração).
- Rota /api/mika/concierge-day só leitura. CI verde. Aguarda "publicar #127".
- Próximo passo sugerido: aviso com o app fechado (web push com chaves VAPID no Vercel).

## 43. Publicação #127 (06/12, ~18h31)
- Dono: "Publicar". PR #127 mesclado; deploy dpl_2AzHn51ENyiFqNiNCgcDF3ERJLSs (commit aa3b320) promovido. /api/version confirma; /api/mika/concierge-day responde 401 sem login (esperado).
- Rollback: dpl_BGx7JWaJf7C1kJfE1Z3c4yWnrmez (#124–#126). Sem migração.

## 44. Avisos com o app fechado (PR #128, 06/12, ~20h30)
- Dono: "Sim, faça o seu melhor". Web Push com node:crypto (RFC 8291/8292), sem dependência nova; round-trip de criptografia e assinatura VAPID verificados em teste.
- Tabelas myryra_push_subscriptions (RPCs com 2ª etapa, chaves não legíveis, máx. 10 aparelhos) e myryra_push_log (deduplicação). HML P1–P9 PASS.
- Despachante /api/push/dispatch protegido por segredo; agendamento pg_cron + pg_net a cada 5 min com segredo no Vault (fora do Git).
- Avisos: hora de sair (10 min antes) e prepare-se (19h). Service worker sem cache; manifesto + ícones (iPhone exige Tela de Início).
- Pendente: autorização para gerar/colocar chaves VAPID + segredo (Vercel e Vault) e aplicar migrações em PROD; depois publicar.

## 45. Publicação #128 (06/12, ~20h55)
- Dono: "Subida da publicação 128". Migração `web_push` aplicada em PROD; PR #128 mesclado; deploy dpl_ADgA5S9TsSwQxcadvjEivZizf2dZ (commit 15b4ba3) promovido; /api/version e /sw.js confirmados.
- Geração das chaves pelo agente foi **bloqueada pela política de segurança** (segredos ficam com o dono). Sem as chaves o recurso fica desligado (botão oculto, despachante sem efeito).
- Próximos passos do dono: gerar as chaves no próprio navegador, colocar `NEXT_PUBLIC_VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `PUSH_CRON_SECRET` no Vercel (Production) e o segredo `myryra_push_cron_secret` no Vault do Supabase PROD. Depois: migração `push_scheduler` + novo deploy.
- Rollback: dpl_2AzHn51ENyiFqNiNCgcDF3ERJLSs (#127).

## 46. Android: site pronto para a Google Play (PR #129, 06/12, ~21h15)
- Decisão do dono: **empacotar o site como app (TWA)**; ainda não tem conta na Play.
- Achado: não existia "Excluir minha conta" (exigência da Play e da LGPD). Criado /excluir-conta + /api/me/delete-account (confirmação EXCLUIR, login recente, 2ª etapa, bloqueia assinatura paga ativa). Cascata testada no HML (D1 PASS). Única FK sem cascata: billing_financial_care_audit.actor_id (atores de suporte) → erro tratado com contato do suporte.
- Manifesto completo + ícones (adaptável), service worker global com tela offline (sem cache), assetlinks via `ANDROID_TWA_SHA256`, detecção do app (`/hoje?app=android`) escondendo contratação (UI e API).
- `apps/android-twa/twa-manifest.json` e `docs/ANDROID_PLAY_LAUNCH.md`. Recomendação: conta de organização (CNPJ + D-U-N-S) para evitar o teste fechado de 12 pessoas/14 dias.
- CI verde. Aguarda "publicar #129".

## 47. Andamento do dono (06/12, ~22h40)
- D-U-N-S solicitado (conta Google Play de organização).
- Conta Asaas de **produção aprovada** (Myryra Tecnologia Ltda). Próximo: dono gera chave de API de produção e token do webhook e coloca **direto no Vercel**; cobrança continua desligada até autorização escrita.
- Variáveis envolvidas: `ASAAS_API_KEY`, `ASAAS_WEBHOOK_TOKEN`, `ASAAS_ENVIRONMENT`; travas: `BILLING_LIVE_CHARGES_AUTHORIZED`, `BILLING_CHECKOUT_ENABLED`, `BILLING_ENTITLEMENTS_ENABLED`.
- Webhook: https://www.myryra.com/api/billing/webhooks/asaas (header asaas-access-token), eventos de Cobranças e Assinaturas.

## 48. Chaves de produção do Asaas no ar (06/12, ~23h15)
- Dono colocou `ASAAS_API_KEY`, `ASAAS_ENVIRONMENT`, `ASAAS_WEBHOOK_TOKEN` (Production) no Vercel e configurou o webhook no Asaas. Valores não foram lidos pelo agente.
- Redeploy da mesma versão (#128) bloqueado até confirmação; dono: "autorizo publicar com as chaves do Asaas". Deploy dpl_FSMDw1uNiFDKE1kNDGHSRkevuZSr promovido (/api/version confirma); webhook ativo na rota (GET → 405, esperado).
- Travas seguem desligadas em produção: `BILLING_CHECKOUT_ENABLED=false`, `BILLING_ENTITLEMENTS_ENABLED=false`. Nenhuma cobrança possível.
- Pendente: teste do webhook pelo painel do Asaas (conferir nos logs da Vercel) e autorização escrita para ligar a cobrança real.
- Rollback: dpl_ADgA5S9TsSwQxcadvjEivZizf2dZ.

## 49. Webhook do Asaas testado (06/12, ~23h45)
- Dono criou cobrança de teste no Asaas produção (veio como **assinatura** recorrente de R$ 10 em boleto; orientado a remover a assinatura). Taxa observada no boleto: R$ 1,08 (líquido R$ 8,92).
- Envio do Asaas chegou ao site e recebeu **503** (esperado: webhook fechado até `BILLING_LIVE_CHARGES_AUTHORIZED=true`). Asaas aplicou penalização na fila.
- Ao ligar a cobrança: reativar a fila do webhook no Asaas; o token só será validado nesse momento (401 = tokens diferentes).

## 50. COBRANÇA REAL LIGADA (06/12, ~23h50)
- Autorização escrita do dono: "autorizo ligar a cobrança real" (23h47).
- Vercel Production: `BILLING_LIVE_CHARGES_AUTHORIZED=true` (criada), `BILLING_CHECKOUT_ENABLED=true`, `BILLING_ENTITLEMENTS_ENABLED=true` (comentário com a autorização em cada variável).
- Deploy dpl_52gf1WspNwfaqk2g2zQqKJCnqzhh promovido. /planos em produção mostra "Assinar Pro" (R$ 29,90) e "Assinar Premium" (R$ 49,90); checkoutOpen=true.
- Limites do Free agora valem (1 jornada ativa, 10 interações/dia com a MIKA).
- Próximo: dono reativa o webhook/fila no Asaas; assinatura real de teste + conferência do plano + estorno.
- Ajuste menor pendente: aviso "ainda não disponíveis" em "Minha assinatura" aparece para visitante sem login.
- Rollback rápido: voltar as 3 variáveis para false/remover e redeploy, ou promover dpl_FSMDw1uNiFDKE1kNDGHSRkevuZSr (env antigas ficam no deploy antigo).

## 51. Erro na contratação + nome do autenticador (06/12, ~23h55)
- Erro "Contratação ainda não disponível": `ASAAS_ENVIRONMENT` (Production) continha a **chave de API do Asaas** em vez de `production` (colagem no campo errado). Corrigido para `production` (plain). **A chave apareceu no contexto do agente ao diagnosticar → recomendada rotação imediata** (gerar nova no Asaas, colocar em `ASAAS_API_KEY`, revogar a antiga). Valor não registrado em nenhum lugar.
- Autenticador mostrava "atomo-productivity-git-feat-myryra-mvp1…": PR #130 passa `issuer: "MYRYRA"` (web e nativo) + corrige aviso de planos para visitantes. CI pendente.
- Próximo deploy (com a correção do ambiente e o #130) aguarda a rotação da chave.

## 52. Chave trocada + correção publicada (07/12, ~00h02)
- Dono trocou a chave de API do Asaas (atualizada no Vercel; valor não lido). `ASAAS_ENVIRONMENT=production`; 3 travas ligadas.
- PR #130 mesclado (issuer MYRYRA no autenticador; aviso de planos). Deploy dpl_H9KwLiL6y4me7iAjKEcXhayHsqWj promovido; /api/version confirma.
- Próximo: dono refaz a assinatura de teste; agente confere webhook/inbox e ativação do plano.
- Rollback: dpl_52gf1WspNwfaqk2g2zQqKJCnqzhh.

## 53. Validação da cobrança — parcial (07/12, ~00h06)
- ✅ Contratação ponta a ponta até o Asaas: cliente criado, assinatura Premium mensal criada, vínculo gravado (asaas_customer_links, asaas_provisioning_operations=completed, asaas_subscription_links).
- ⏳ Não validado: recebimento do webhook (nenhum evento no inbox após a criação; fila provavelmente pausada pelos 503 anteriores) e ativação automática do plano após pagamento.
- Dono decidiu pagar depois e considerar validado por ora. Risco registrado: enquanto a fila do webhook não estiver ativa e respondendo 200, um pagamento real não ativa o plano sozinho.
- Pendências: reativar fila do webhook e conferir 200; pagar/estornar o teste ou cancelar a assinatura de teste Premium; nota fiscal no Asaas.

## 54. Publicação #129 — Android pronto (07/12, ~00h10)
- Dono: "publicar #129". PR mesclado sem conflito; testes locais 381/382 (falha conhecida availability-regression). Deploy dpl_2Gw7iinvm8jFW4GcgaWcd2dZNXS7 promovido.
- Conferido em produção: /manifest.webmanifest (ícones, maskable, atalhos), /excluir-conta (página pública + botão de entrar), /.well-known/assetlinks.json responde `[]` (aguarda `ANDROID_TWA_SHA256`; é estático no build → exige novo deploy depois de definido).
- Próximos passos do dono: D-U-N-S → conta Play (organização) → pacote no PWABuilder → envio → SHA-256.
- Rollback: dpl_H9KwLiL6y4me7iAjKEcXhayHsqWj.

## 55. P0 no primeiro pagamento real (07/12, ~00h20)
- Dono pagou o teste Premium (R$ 49,90, Pix). Webhook chegou com token válido (200) e gravou PAYMENT_RECEIVED, mas o plano **não ativou**.
- Causa: IDs de produção do Asaas têm sublinhado (`pay_0_…`); validações no código e no banco só aceitavam `[A-Za-z0-9]` → ativação ignorada em silêncio. O pagamento manual de R$ 10 (cobrança criada à mão) foi ignorado corretamente (não ligado a conta).
- PR #131: aceita `[A-Za-z0-9_-]` (prefixo fixo, tamanho limitado) no código e no banco. HML A1–A3 PASS.
- Migração PROD bloqueada até autorização explícita do dono. Após aplicar + publicar, o pagamento já feito ativa na sincronização ao abrir /planos ou no reenvio do Asaas.

## 56. Correção da ativação publicada (07/12, ~00h25)
- Dono: "autorizo". Migração `asaas_production_ids` aplicada em PROD; PR #131 mesclado (CI verde); deploy dpl_GEnhj4gjQs2wMnYh5Z8L28C5xffS promovido.
- Ativação do pagamento já feito: ao abrir /planos logado, o site chama /api/billing/subscription/sync, que relê o pagamento no Asaas e ativa (idempotente).
- Rollback: dpl_2Gw7iinvm8jFW4GcgaWcd2dZNXS7 (a migração só amplia validações e pode ficar).

## 57. Premium ativado + ajustes (07/12, ~00h30)
- ✅ **Fluxo de cobrança validado de ponta a ponta**: pagamento Pix de R$ 49,90 → aviso do Asaas → sincronização → Premium ativo até 10/01/2027 (billing_payment_activations + billing_subscriptions premium/active/asaas).
- Problema de tela: /planos seguia mostrando "Assinar Premium" para quem já é Premium → PR #132 mostra "Seu plano atual". CI pendente; aguarda "publicar".
- Concierge: dono relatou que "Meus gostos" salva mas nada visível acontece (os gostos só alimentam a conversa com a MIKA no Organiza). Proposta de Concierge v2 apresentada.

## 58. #132 publicado + Concierge v2 (PR #133) (07/12, ~00h40)
- #132 (plano atual na página de Planos) mesclado e publicado: dpl_3Yk18xfYBmSFz9dmrxaDfB11GTu4 (/api/version confirma). Rollback: dpl_GEnhj4gjQs2wMnYh5Z8L28C5xffS.
- Concierge v2 (PR #133, CI verde): "Peça à MIKA" no Resolve → plano + ações prontas (restaurantes, hotel, rota, Uber, WhatsApp, Adicionar à agenda). Links montados no servidor; endereços nunca vão à IA (@casa/@trabalho); eventos validados; conta no limite diário da MIKA. Resolve mostra favoritos e gostos; Meus gostos mostra pedidos prontos após salvar. Sem migração. Aguarda "publicar #133".

## 59. Publicação #133 — Concierge v2 (07/12, ~00h42)
- Dono: "publicar #133". Mesclado; deploy dpl_A1jpjsFgaKYgRqgLVa1DvJdBVeRq promovido; /api/version confirma. Sem migração.
- Pendente: teste real do "Peça à MIKA" pelo dono (resposta da IA em produção).
- Rollback: dpl_3Yk18xfYBmSFz9dmrxaDfB11GTu4.

## 60. Concierge: localização + pesquisa de APIs de reserva (07/12, ~00h55)
- Teste do dono: sem endereço, a MIKA não definiu "perto de casa" e sugeriu "Definir endereço residencial"; não criou o compromisso.
- PR #134: botão "📍 Usar minha localização" (permissão do aparelho, ~100 m, só no servidor; IA recebe apenas `hasCurrentLocation`/`@aqui`), fallback casa → localização → cidade, proibido sugerir "cadastrar endereço", calendar obrigatório com dia+hora. Sem migração. Aguarda "publicar #134".
- Pesquisa de integrações (dez/2026):
  - Booking.com Demand API: só para Managed Affiliate Partner com contrato e gerente de conta (sem autoatendimento).
  - Amadeus Self-Service: encerrado em 17/07/2026; só Enterprise com contrato.
  - Uber: Guest Rides API (Uber for Business) permite pedir corrida para terceiros, mas exige conta empresarial e a corrida é cobrada da empresa.
  - Restaurantes no Brasil: iFood comprou a Get In e lançou "iFood Reservas" (com Get In e Tagme); Tagme/Resy; Reserve with Google só para parceiros com contrato com os restaurantes.
  - Viável já: Google Places API (autoatendimento, pago por uso) para mostrar restaurantes/hotéis reais; programas de afiliados (Booking/Expedia) para comissão em links.

## 61. #134 publicado + Google Places (PR #135) (07/12, ~01h00)
- Dono: "publicar #134" → mesclado; deploy dpl_8iAsMzDitiacmhNdtNLKAH2SqfaR promovido (/api/version confirma). Rollback: dpl_A1jpjsFgaKYgRqgLVa1DvJdBVeRq.
- Dono aprovou Google Places. PR #135: lugares reais (nota, aberto agora, preço, endereço) com Mapa/Uber/Ligar/Site/Agendar aqui; máx. 2 buscas por pedido; Google nunca recebe endereços salvos (só termos + posição ~100 m ou cidade); atribuição exibida; sem a chave nada muda.
- Pendente do dono: criar chave no Google Cloud (Places API (New)), restringir à API, limitar cota diária e orçamento, colocar `GOOGLE_PLACES_API_KEY` no Vercel; depois "publicar #135".

## 62. Publicação #135 — Google Places (07/12, ~11h45)
- Dono cadastrou `GOOGLE_PLACES_API_KEY` (Production; presença confirmada sem ler o valor) e pediu "publicar a 135".
- PR #135 mesclado (CI verde); deploy dpl_6khpbXx1r6gQ6Zi1rqz6fqMjHgts promovido; /api/version confirma.
- Pendente: teste real do dono (pedido com restaurante/hotel); se a busca falhar, registro "[places] search failed {status}" nos logs da Vercel.
- Rollback: dpl_8iAsMzDitiacmhNdtNLKAH2SqfaR.

## 63. Google Places validado + novo layout (PR #136) (07/12, ~12h05)
- ✅ Teste do dono: restaurantes reais aparecendo (nota, preço, aberto agora, endereço); "Agendar aqui" gravou eventos em `events` (conferido: "Jantar italiano — Sapore Italia", 11/12 20h).
- Dono pediu layout melhor e perguntou onde o compromisso aparece (só no Organiza → Agenda; o Hoje mostrava apenas hoje/amanhã).
- PR #136 (CI verde): carrossel de lugares com distância, botão Escolher → painel "Sua escolha" (Agendar aqui, Uber, Reservar, Convidar no WhatsApp com o lugar, Site); atalhos numa linha; passos genéricos removidos; formulários manuais recolhidos; favoritos em faixa; "Na agenda ✓ — Organiza → Agenda" com link; Hoje ganha "Próximos compromissos" (8 dias). Sem migração. Aguarda "publicar #136".

## 64. Publicação #136 — novo layout do concierge (07/12, ~12h15)
- Dono: "Publicar". Mesclado; deploy dpl_GwwMCJhL5tib7YmEGagrfXNj88n7 promovido; /api/version confirma. Sem migração.
- Rollback: dpl_6khpbXx1r6gQ6Zi1rqz6fqMjHgts.

## 65. Padrão de layout (PR #137) + MIKA Suporte N1 (PR #138) (07/12, ~13h20)
- Dono: "sim, seguir" para os dois.
- #137 (CI verde): `PAGE_WIDTH` (max-w-6xl) em todos os planetas e páginas internas; barra superior alinhada; `PlanetHeader` único; desktop em 2 colunas (Hoje, Resolve, Ensina); fundo/padding iguais; regra em docs/DESIGN_SYSTEM.md. Sem migração.
- #138 (CI verde): MIKA resolve no chat, só na própria conta: plano/validade/renovação; cobrança em aberto com QR Pix + copia e cola + link Asaas; cancelar renovação com confirmação; reembolso ≤7 dias vira pedido prioritário (aprovação humana); e-mails automáticos de chamado (cliente + `SUPPORT_ALERT_EMAIL`/support@). Cliente Asaas ganhou só GET pixQrCode. Sem migração.
- Diagnóstico registrado: antes, e-mail só saía quando o time respondia; sem alerta de chamado novo; sem Pix/cancelamento/reembolso no chat.
- Aguardam "publicar #137 e #138".

## 66. Publicação #137 + #138 (07/12, ~12h53)
- Dono: "publicar". PRs mesclados; testes locais 392/393 (falha conhecida); deploy dpl_CPzBWxSRkPsPfs3kPYCQNX3xaC5K promovido; /api/version confirma. Sem migração.
- Pendente: testes do dono (layout em desktop/celular; MIKA "qual é o meu plano", "Pix", chamado → 2 e-mails).
- Rollback: dpl_GwwMCJhL5tib7YmEGagrfXNj88n7.

## 67. Uma MIKA só (#140) publicada; Professora com progresso e áudio (#141) em revisão — 07/12

- **#140** (aprovado pelo dono, item 1 de 3): o botão ✦ MIKA encaminha numa conversa só para Concierge (plano dentro do chat), aula (Ensina com `?topic=`), tarefa (botão Criar tarefa), sonho (Planeja com `?goal=`) ou suporte N1. Uma única chamada de IA. Nada é criado sem o toque da pessoa, e pedidos encaminhados não viram chamado. CI verde (quality, myka-regression). Merge 4ee6b2f.
- **Publicação autorizada pelo dono** ("subir a PR #140"): deploy dpl_2roZkXyxRY8RLuXSfVDuAsyvockj promovido; /api/version confirma. Rollback: dpl_CPzBWxSRkPsPfs3kPYCQNX3xaC5K.
- **Chaves de push:** o dono cadastrou as 3 no Vercel. Conferido só o nome e o ambiente, sem ler valores: NEXT_PUBLIC_VAPID_PUBLIC_KEY (preview e production), VAPID_PRIVATE_KEY (production), PUSH_CRON_SECRET (production). Este deploy já inclui as chaves, então "Ativar notificações" e "Testar" passam a funcionar.
- **Agendador:** a migration 20261206231000_push_scheduler.sql continua **sem aplicar** em PROD. Falta o segredo `myryra_push_cron_secret` no Vault do Supabase, com o mesmo valor do PUSH_CRON_SECRET, e a autorização explícita do dono.
- **#141** (item 2 de 3): progresso por assunto, calculado das aulas e das revisões de 1, 3 e 7 dias, com nível sugerido. Rota GET /api/mika/lessons/progress usa requireUser e lê só as linhas da própria pessoa. Sem migração. Áudio pelo navegador: ouvir a explicação; nas aulas de idioma, ouvir e repetir cada frase com nota de semelhança. Testes: 393 passam; a única falha é availability-regression, que já falhava antes. Aguardando CI e "publicar".
- **#139** (grade do Ensina): ainda aguarda "publicar".

## 68. #139 e #141 publicadas — 07/12 14:16

- O dono autorizou ("publicar"). A #139, com a grade do Ensina, entrou como c332ff0.
- A #141 tinha conflito com a #139 e com o `?topic` da #140 no arquivo do Ensina. Mantive as três mudanças:
  - efeito de progresso;
  - efeito de `?topic`;
  - coluna com `row-start` condicional e o cartão Seu progresso.
- Depois disso, 394 testes passam; a única falha é availability-regression, que já falhava antes. CI verde. Merge b7c3222.
- Deploy dpl_HLi3ZBaM2dx8UZQDFPEmEW1Qb46T promovido; /api/version confirma. Rollback: dpl_2roZkXyxRY8RLuXSfVDuAsyvockj.
- Continua pendente: o agendador de push (segredo no Vault + autorização) e o item 3, Concierge com viagem completa.

## 69. Agendador de notificações ligado em PROD — 07/12 14:40

- O dono autorizou com a mensagem "chaves colocadas, autorizo ligar o agendador".
- O segredo `myryra_push_cron_secret` foi criado no Vault de PROD às 17:34 UTC. Conferi só pelo nome, sem ler o valor.
- Apliquei a migration `push_scheduler` em PROD (qothgddrvrpeqsprslqk). O job `myryra-push-dispatch` (jobid 1, `*/5 * * * *`) está ativo.
- Primeira execução às 17:40 UTC: o cron terminou com status succeeded, e a chamada para /api/push/dispatch respondeu **200** `{"sent":0}`. O segredo do Vault bate com o PUSH_CRON_SECRET do Vercel; se não batesse, a resposta seria 401. Ainda não há notificação na fila.
- Para desligar: `select cron.unschedule('myryra-push-dispatch');`
- Teste do dono: ativar as notificações em Configurações, tocar em Testar e esperar um lembrete de tarefa ou de compromisso.

## 70. Pendências do dono atualizadas — 07/12 14:48

- Concluído pelo dono:
  - assinaturas e reembolsos de teste removidos do Asaas;
  - e-mail do Suporte N1 recebido, o que valida o envio pelo Resend;
  - as 2 chaves sandbox revogadas;
  - cadastro do D-U-N-S/Play Console feito, aguardando retorno.
- Ainda abertos:
  - NFS-e no Asaas;
  - hCaptcha de HML;
  - testar notificações e as features #140/#141;
  - SHA-256 do app Android, depois da aprovação;
  - WhatsApp em 13/12.

## 71. Correções de base: diagnóstico, sem mudança de código — 07/12 14:55

- **availability-regression** falha só no sandbox, por `Cannot find module 'date-fns-tz'`. O sandbox não tem node_modules nem rede para instalar. No CI, `myka-regression` e `validate-preview` rodam `npm ci` e depois `npm test`, e passam. Não há bug no produto; nada a corrigir.
- **Histórico de migrações:** a versão gravada em PROD (`20261207173538_push_scheduler`) é diferente da do arquivo no repositório (`20261206231000`). Isso vale para **todas** as migrações aplicadas pelo MCP: o banco grava a hora real da aplicação. Nenhum workflow roda `supabase db push`, então não existe risco de reaplicação automática. A doc `mika-professora-recuperacao-migracoes.md` proíbe mexer em `schema_migrations` de PROD, e a mantive como está. A correspondência continua pelo **nome** da migration.

## 72. Concierge com viagem completa (#142) — em revisão — 07/12

- O plano estruturado ganhou o campo opcional `trip` (anyOf null/objeto no schema strict). `buildTrip` valida:
  - datas futuras e no máximo 10 dias;
  - pessoas de 1 a 10;
  - transporte em uma lista fechada;
  - paradas sem duplicatas e dentro das datas.
- Todos os links são montados no servidor: Google Voos, ônibus, rota de carro, Booking, eventos, tempo e Maps de cada parada.
- Toda viagem recebe hotéis reais por 1 busca no Places, mesmo sem a ação de hotel.
- TripCard tem abas por dia e dois botões:
  - "Colocar viagem na agenda": um bloco com a viagem toda mais os itens com horário, só futuros, até 20;
  - "Criar checklist da mala": tarefas com prazo na véspera da viagem.
- `max_output_tokens` passou de 900 para 2200 e o timeout da IA de 20 s para 40 s.
- O teste concierge-v2 passou a copiar trip.ts junto. Ficaram 395 testes passando; a única falha é availability-regression, que ocorre só no sandbox. CI verde.
- Risco a validar após publicar: o schema strict com `anyOf` aninhado. Se a OpenAI recusar, o Resolve mostra "indisponível". Rollback: o deploy anterior.

## 73. #142 publicada — 07/12 15:06

- O dono autorizou com "Publicar". Merge 0ef5d8d; deploy dpl_BbZh1wovTYTYiEqNKc6t8UafYwDt promovido e confirmado em /api/version.
- Rollback: dpl_HLi3ZBaM2dx8UZQDFPEmEW1Qb46T.
- Pendente: o primeiro pedido real de viagem, para validar o schema strict com `trip` na OpenAI. Depois do teste do dono, conferir os logs de /api/mika/concierge-plan.

## 74. Feedback de usuários: tela esticada e agenda do celular (#143) — em revisão — 07/12 17:20

- **Causa da tela esticada:** grades sem colunas definidas no mobile (`grid gap-N lg:grid-cols-…`) cresciam até o min-content e passavam da largura da tela. O navegador reduzia o zoom, deixando a fonte pequena e sem quebra de linha.
  - Correção: `grid-cols-1` em 21 arquivos, `min-w-0` nas colunas da Você, `overflow-x: clip` em html/body, viewport explícito e títulos com `line-clamp-2`.
- **Agenda do celular:** o feed ICS não trazia a tabela `events`, onde ficam os compromissos criados pela MIKA.
  - O feed agora inclui `events` (owner, sem deletados, sem os vinculados a aula), com LOCATION; a duração máxima no ICS passou para 14 dias.
  - Novos botões Google Agenda e iPhone/Outlook (.ics) depois de agendar, no Resolve e na viagem.
  - Painel de assinatura também em Organiza → Agenda.
- CI verde. Sem migração.
- **Proposta "formato Amazon"** (atalhos + prateleiras horizontais) mostrada ao dono; aguardando aprovação.

## 75. #143 publicada — 07/12 17:10

- O dono autorizou com "Publicar".
- Merge: d35922e.
- Deploy dpl_DQRy8RF3cZqmXs2BVWVHBe51LEBV promovido e confirmado em /api/version.
- Rollback: dpl_BbZh1wovTYTYiEqNKc6t8UafYwDt.
- Formato Amazon ainda aguardando aprovação.

## 76. Formato Amazon em todas as páginas (#144) — em revisão — 07/12 17:35

- O dono escolheu "Formato Amazon em todas", replicando o padrão de abas do Organiza.
- Antes, simulei a Você em 393 px com o CSS de produção (pós-#143): `scrollWidth` 393, sem estouro. A tela esticada já estava resolvida.
- Mudanças:
  - **Você:** HomeShelves com topo compacto, caixa "Peça à MIKA" (evento `myryra:open-mika` abre o chat), atalhos redondos, prateleiras laterais e quadros da semana.
  - **Novos componentes:** Shelf/ShortcutRow e PlanetTabs/TabPanel. As abas têm âncoras, então links antigos abrem a aba certa, e os painéis ocultos continuam montados.
  - **Planeja:** abas em todos os tamanhos de tela.
  - **Ensina e Resolve:** abas só no celular.
- CI: a primeira execução falhou no lint do React Compiler (atribuição a `location.hash`). Troquei por `history.replaceState` + `HashChangeEvent`; CI verde.
- Render simulado da Você em 393 px: `scrollWidth` 393, só as prateleiras rolam para o lado.

## 77. #144 publicada — 07/12 19:25

- O dono autorizou com "Publicar".
- Merge 586220d. O deploy dpl_AaD4uNTKH7YNkKpe1CWwBM2itXUT foi promovido e confirmado em /api/version.
- Rollback: dpl_DQRy8RF3cZqmXs2BVWVHBe51LEBV.
- Pendente: o dono conferir no celular as 4 páginas (Você, Planeja, Ensina e Resolve).

## 78. MIKA no WhatsApp (#145) e melhorias 6 a 10 (#146) — em revisão — 07/12 20:50

- **#145 WhatsApp:**
  - webhook Cloud API com assinatura HMAC conferida, idempotência, limite de 40 mensagens/dia e resposta via `after()`;
  - vínculo da conta por código de 6 dígitos (15 min); intents rápidas (hoje, anotar, ajuda, desconectar) e IA com links para o app.
  - Migração `whatsapp` aplicada em HML. O teste de RLS não rodou: o Supabase pediu aprovação ao dono e ninguém respondeu a tempo.
  - PROD aguarda: decisão do número (A, B ou C), chaves `WHATSAPP_*` no Vercel e autorização.
  - Pesquisa: a coexistência exige o app Business em uso há 7 dias ou mais e normalmente passa por um parceiro (BSP). Mensagens de serviço são cobradas desde 01/10/2026, com 1.000 grátis por número por mês.
- **#146 melhorias:**
  - 6: prateleiras no Organiza;
  - 7: primeiros passos na Você;
  - 8: GrowthLayer + `/api/telemetry/client-error` (logs `[client-error]` sem dados pessoais) + `app/error.tsx`;
  - 9: aviso de limite com planos, nunca no Android nem para Premium;
  - 10: convite após missão ou viagem.
  - O primeiro CI falhou no tsc (id opcional da tarefa); corrigido, CI verde. Sem migração.

## 79. #146 publicada; decisão do WhatsApp — 07/12 20:55

- O dono autorizou com "Publicar 146".
- Merge d0c3f74; deploy dpl_59GqmhGquQSQnJJTjijJUWnxqpgJ promovido e confirmado em /api/version.
- Rollback: dpl_AaD4uNTKH7YNkKpe1CWwBM2itXUT.
- **WhatsApp:** o dono escolheu a opção **A**, um chip novo dedicado à MIKA; o (11) 94812-6660 continua no app para o atendimento humano.
- A configuração da Meta fica para quando o dono estiver no computador. O #145 continua aberto, aguardando:
  - as chaves;
  - o teste de RLS em HML;
  - a autorização da migração em PROD.

## 80. Limpeza em PROD; e-mail N1 (#147); estudo, revisão, resumo semanal e cancelamento (#148) — 07/12 22:40

- **Limpeza autorizada** pelo dono ("autorizo a limpeza"): job `myryra-cron-history-cleanup` (`17 4 * * *`) ativo em PROD, apagando `cron.job_run_details` com mais de 7 dias. Migration registrada no #147.
- **#147, MIKA responde e-mails N1:**
  - webhook Resend Inbound com assinatura Svix e conteúdo buscado na Receiving API;
  - sem dados de conta nas respostas, porque remetente de e-mail pode ser falsificado;
  - só responde remetente autenticado (DMARC/SPF/DKIM); anti-loop; até 3 respostas por remetente por dia;
  - encaminha para `SUPPORT_HUMAN_EMAIL` o que precisa de humano; o remetente fica guardado como hash.
  - Migration `support_email_log`: HML aplicada, PROD aguarda autorização. CI verde.
- **#148:**
  1. estudo por jornada (`/api/journeys/study`, somente leitura);
  2. lembrete de revisão às 9h (push kind `review`);
  3. resumo semanal por e-mail (domingo, uma vez por semana ISO, opt-out com link em um clique; GET mostra um botão e POST descadastra);
  4. retenção no cancelamento (o que continua valendo, opção Pro, motivo registrado sem dados pessoais).
  - Migration `push_review_kind`: HML aplicada. PROD aguarda autorização para ela e para o agendador do e-mail semanal. CI verde.
- Sem autorização, o deploy não quebra nada: as inserções com os novos `kind` falham de forma controlada e o envio é pulado.

## 81. #147 e #148 publicadas, com as estruturas em PROD — 07/12 22:58

- O dono autorizou com a mensagem "autorizo aplicar em produção as estruturas do e-mail e das revisões e publicar #147 e #148".
- **Migrações aplicadas em PROD:**
  - `support_email_log` (RLS ativa);
  - `push_review_kind` (tipos leave, prep, test, review e weekly_email);
  - `weekly_email_scheduler`.
  - Na primeira tentativa, o scheduler colidiu na versão de `schema_migrations` porque as três foram aplicadas em paralelo. Reapliquei sozinho e funcionou. Agora há 3 jobs ativos: push-dispatch, cron-history-cleanup e weekly-email (`41,51 21 * * 0`).
- **Publicação:**
  - merges eec1b72 (#147) e c45407f (#148);
  - deploy dpl_AyGQJJURaCjDLHd5GVZGF3Zg9MDv promovido e confirmado em /api/version;
  - rollback: dpl_59GqmhGquQSQnJJTjijJUWnxqpgJ.
- **Pendente com o dono:** configurar o Resend Inbound, o encaminhamento do support@ e as variáveis `SUPPORT_EMAIL_AUTOREPLY`, `RESEND_INBOUND_WEBHOOK_SECRET`, `SUPPORT_HUMAN_EMAIL` e `WEEKLY_EMAIL_ENABLED`.
- O comando em segundo plano que esperava o CI foi interrompido pelo ambiente. Não fazia falta: o CI dos dois PRs já tinha sido conferido como verde antes dos merges.

## 82. Valor único (#149) — em revisão — 07/12 23:40

- O dono aprovou os itens 1 a 4 e pediu uma apresentação leve, fluida e coerente.
- **Itens:**
  1. agenda que aprende (`/api/mika/best-times`, somente leitura; agendamento só no toque);
  2. parceiro de compromisso (cheer só do parceiro aceito, 1 por dia; nudge semanal às 18h depois de 4 dias parado);
  3. Bom dia com a MIKA (voz do navegador, sem servidor);
  4. LinkedIn (Add to Profile com `certUrl` + compartilhar).
- **Layout:** voz como botão redondo ao lado da saudação; melhor horário em uma linha só, oculta enquanto a MIKA aprende; certificado com uma ação principal e o resto em "Compartilhar e gerenciar"; link cru removido da tela.
- **Migração** `push_buddy_kinds`: HML aplicada; PROD aguarda autorização.
- **Testes:** 413 passando; a única falha é availability-regression, que ocorre só no sandbox. CI verde.

## 83. #149 publicada; #150 (pausar áudio + prática de idioma) em revisão — 07/12 23:31

- O dono autorizou com "Publicar 149", em resposta ao pedido "autorizo aplicar em produção e publicar #149".
- Migração `push_buddy_kinds` aplicada em PROD.
- Merge cabc005; deploy dpl_8BpQnQtsHBQFcZxuk76G2eJgghLX promovido e confirmado em /api/version. Rollback: dpl_AyGQJJURaCjDLHd5GVZGF3Zg9MDv.
- **#150**, a pedido do dono, com print do Android:
  - **Pausar/Continuar/Parar:** a pausa é emulada por `cancel` + posição via `onboundary`, porque `pause()` não é confiável no Android.
  - **Bug do print:** a prática de mandarim usava "olá". Agora o filtro de escrita vale para zh, ja, ko e ru, e a romanização entre parênteses não é falada nem avaliada.
  - CI verde.

## 84. #150 publicada — 07/12 23:48

- O dono autorizou com "Publicar 150".
- Merge 0f0678f.
- Deploy dpl_H7jzTLA2NrffBmLYam2UuPqPL5X5 promovido e confirmado em /api/version.
- Rollback: dpl_8BpQnQtsHBQFcZxuk76G2eJgghLX.

## 85. Prateleiras e Organiza no formato Amazon (#151) — em revisão — 08/12 00:05

- O dono mandou um print do Android: as prateleiras da Você abriam já roladas para a direita.
  - Causa: `snap-mandatory` fazia o navegador encaixar no último card quando os dados carregavam.
  - Correção: `snap-proximity` + `scrollLeft = 0` ao montar.
- **Organiza** (o dono achou a tela "muito carregada"):
  - novo módulo padrão `home` com atalhos redondos e prateleiras, ou um estado vazio;
  - Tarefas com abas em pílula no lugar dos 4 cartões de 116 px;
  - Conta em lista compacta;
  - o VyraHome legado deixou de ser renderizado.
- Testes antigos ajustados ao novo padrão `home`. O CI do tsc falhou porque `navigateToQuickAction` é opcional; corrigido com `?.()`. CI verde.

## 86. #151 publicada — 08/12 00:05

- O dono autorizou com "Publicar 151".
- Merge 55f96df.
- Deploy dpl_GPqC9gG9wEpyXhiabqrChHrf3opj promovido e confirmado em /api/version.
- Rollback: dpl_H7jzTLA2NrffBmLYam2UuPqPL5X5.

## 87. Atalho "No celular" no lugar de "Privacidade" (#152) — em revisão — 08/12 00:15

- O dono sugeriu a troca.
- `/dashboard#calendar-feed` abre a Agenda e rola até o painel do link da agenda do celular. A Privacidade continua no rodapé e em Conta.
- A ShortcutRow também volta ao início quando a tela carrega.
- CI verde.

## 88. #152 publicada — 08/12 00:14

- O dono autorizou com "Subir o 152".
- Merge 4db080a; deploy dpl_GRAHWfkCMDnfRGTWYyT4M6r1As7L promovido e confirmado em /api/version.
- Rollback: dpl_GPqC9gG9wEpyXhiabqrChHrf3opj.

## 89. WhatsApp: áudio, foto e prova de missão (no #145) + backlog — 08/12 00:30

- O dono aprovou os itens 1, 2 e 3 e pediu os itens 4 e 5 no backlog, com lembrete.
- Implementado no branch do #145, ainda não publicado:
  - **Áudio:** Whisper pt, com eco "🎙️ Entendi".
  - **Texto e áudio:** uma chamada de IA decide entre:
    - compromisso com data e hora, gravado na tabela `events` sem conflito com o horário atual;
    - tarefa com data;
    - link para Concierge, Ensina ou Planeja;
    - resposta curta.
  - **Foto:** leitura de convite, panfleto ou cartão de consulta vira compromisso; foto que é prova vai para o fluxo de prova.
  - **"prova: ..."**, em texto ou foto:
    - a IA escolhe a missão e julga a prova;
    - missão comum é concluída com o mesmo status-guard, a mesma RPC de política e o mesmo guard do banco usados pelo app;
    - missão de aula exige a avaliação no app.
    - Extraí `EDUCATIONAL_MISSION` para `src/lib/journey/mission-assessment.ts`; o app e o WhatsApp passam a usar o mesmo.
  - **Mídia:** só de hosts da Meta, no máximo 8 MB.
  - Fiz o merge da base (#140 a #152) no branch, com o conflito em home-shelves resolvido. 418 testes passando; CI verde.
- **Backlog**, com lembrete em 13/12 às 10h:
  - item 4: revisão de aula pelo WhatsApp;
  - item 5: Bom dia diário no WhatsApp.
  - Os dois dependem de modelos aprovados pela Meta, têm custo por envio e devem ser recurso Premium.

## 90. Especificação "MIKA Companheira" para aprovação — 08/12 00:45

- Ideia do dono: a MIKA como companheira, para apoiar pessoas isoladas.
- Escrevi a especificação no doc https://claude.ai/artifact/UeeUZ8P1drLApzhHxEzCsF. Ela cobre:
  - princípios: ponte para pessoas reais; sem romance nem dependência;
  - momentos em que a MIKA puxa conversa (no máximo 1 por dia, nunca das 21h às 8h);
  - protocolo de segurança: CVV 188, SAMU 192, 190, 180, Disque 100, fora da cota;
  - memória (30 dias + resumo editável; conteúdo de crise nunca entra na memória);
  - planos;
  - 5 etapas, com piloto fechado.
- Nada foi construído: aguarda as 6 decisões do dono.

## 91. MIKA Companheira, etapas 1 e 2 (#153) — em revisão — 08/12 01:05

- O dono respondeu "Aprovado" às 6 decisões, todas com a minha recomendação. A aprovação ficou registrada no doc da especificação.
- **Etapa 1, segurança:** `phraseRisk` (frases em pt-BR, com exceções para piadas e expressões comuns) + `omni-moderation-latest`.
  - Red team local com 51 frases: 28/28 de risco detectadas e 0/23 falsos alarmes.
  - A resposta de crise não conta na cota, não entra na memória e é registrada só como contagem (`[companion-safety]`).
  - A resposta do modelo também passa pela checagem.
- **Etapa 2:**
  - aba Conversar no painel da MIKA + entrada na Você;
  - consentimento com 18+;
  - persona conforme a especificação;
  - memória visível e editável, opção de puxar conversa, Apagar tudo.
  - O piloto é controlado por `COMPANION_PILOT_EMAILS`, ou por `COMPANION_MODE=on` para todos.
- **Migration `mika_companion`:** RLS do dono; sem UPDATE em messages; retenção de 30 dias via pg_cron, pulada quando o pg_cron não existe (HML não tem).
  - HML: na primeira tentativa a migration falhou porque `cron.job` não existe lá; reapliquei com a condição e passou.
  - PROD aguarda autorização.
- CI verde.

## 92. #153 publicada: MIKA Companheira em piloto fechado — 08/12 10:10

- O dono autorizou com "Publicar 153", em resposta ao pedido "autorizo aplicar em produção e publicar #153".
- **Migration `mika_companion` aplicada em PROD:** 2 tabelas com RLS e o job `myryra-companion-retention` ativo. Ficam 4 jobs: push-dispatch, cron-history-cleanup, weekly-email e companion-retention.
- **Deploy:** merge 0e71afb; dpl_HEhGa4hMPCyiMNshiwz2HYUUqTuy promovido e confirmado em /api/version. Rollback: dpl_GRAHWfkCMDnfRGTWYyT4M6r1As7L.
- **Pendente com o dono:** cadastrar `COMPANION_PILOT_EMAILS` no Vercel. Enquanto não cadastrar, ninguém vê o modo. Ele também precisa testar conversas difíceis antes de convidar outras pessoas.

## 93. Prateleiras abrindo deslocadas no Android (#154), 08/12

- O dono mandou print: "Para hoje" e "Próximos compromissos" abriam no segundo card, com o primeiro cortado à esquerda. A correção do #151 só agia nos primeiros 400 ms.
- Novo hook `useStartAtLeft` em `src/components/shelf.tsx`, usado por `Shelf` e `ShortcutRow`. Ele reseta a rolagem lateral nos casos que deslocavam a fila: cards chegando depois (Mutation/ResizeObserver), `pageshow` e o app voltando a ficar visível. Não reseta depois que a pessoa toca na fila. Também foi adicionado `overscroll-x-contain`.
- CI verde (quality, myka-regression). Publicado com autorização do dono ("Publicar").
- **Deploy:** merge 23bff25; dpl_56pHjAgzjVvyyNnqz2erkQVyVRgu promovido. O domínio www.myryra.com aponta para ele; /api/version ainda devolve a resposta antiga do cache da CDN. Rollback: dpl_HEhGa4hMPCyiMNshiwz2HYUUqTuy.
- Fora do código: avatar da MIKA para o WhatsApp feito a partir da arte do dono (recorte quadrado e pelagem roxa). Nada no repositório.

## 94. "Montar meu plano" da MIKA sem ação (#155), 08/12

- O dono mandou print: pediu à MIKA "Quero ter a missão de ser musculoso", tocou em **Montar meu plano** e nada aconteceu.
- **Causa:** `?goal` só era lido pelo `GoalChips`, que aparece apenas para quem não tem jornadas. Para quem já tem, a âncora é `journey-create-details`.
- **Correção:** `mika-journey-planner.tsx` passa a tratar `?goal`. Ele abre a aba certa, preenche o sonho, rola até a seção e gera só a prévia; salvar continua dependendo da confirmação da pessoa. O `?goal` sai da URL e o teste `one-mika` foi atualizado.
- CI verde. Publicado com autorização do dono ("Publicar 155").
- **Deploy:** merge a362516; dpl_5QgyPLPvtqjXh7xtBL5RNPYTByPX. Rollback: dpl_56pHjAgzjVvyyNnqz2erkQVyVRgu.

## 95. Sonhos do Brasil (#156), 08/12

- O dono pediu valor e marketing a partir do ranking de sonhos dos brasileiros. Os números usados são os da GEM 2025 (Sebrae), mais recentes que os do print, que eram da GEM 2024.
- **Catálogo** `src/lib/dreams/catalog.ts`: 8 sonhos, cada um com contexto para a IA, missões de exemplo e dado com fonte.
- **Planeja:** chips dos sonhos, também para quem já tem jornadas. `?dream=slug` preenche o sonho e gera só a prévia com IA.
- **Você:** Cofrinho do sonho (`dream-piggy.tsx`) sobre `myryra_finance_goals`, com RLS e sem migration. O "Guardei" fica limitado à meta, e o texto diz que o app só anota valores e não movimenta dinheiro. Novo atalho 🐷.
- **Marketing:** páginas estáticas /sonhos e /sonhos/[slug], sitemap.xml, robots.txt e link na página inicial. `safeReturnPath` aceita `/journey?dream=[a-z0-9-]`, com testes contra open redirect.
- CI verde. Página /sonhos/proprio-negocio conferida no Preview. Publicado com autorização do dono ("Publicar").
- **Deploy:** merge 9980a8f; dpl_8i5yhruYUP2dcASun4syfSNArW8i. Rollback: dpl_5QgyPLPvtqjXh7xtBL5RNPYTByPX.
- **Configuração do git local:** o refspec do remote só trazia `main`, o que deixava `origin/fix/mika-professora-hml-20261203` desatualizado. Foi corrigido. #154 e #155 tinham sido feitos sobre uma base antiga, mas o merge squash no GitHub foi limpo e nada se perdeu (#153 segue no ar).

## 96. MIKA Professora só no Ensina e Ensina no padrão visual (#157), 08/12

- O dono mandou prints: a MIKA Professora aparecia na aba "Mais" do Planeja, e o Ensina estava fora do padrão de cores e de layout.
- **Planeja:** a aba "Mais" foi removida. Meus gostos segue no Resolve e nos atalhos da Você.
- **Ensina:** cabeçalho com mascote ("MIKA Professora no seu ritmo."). Superfícies slate e sky foram trocadas pela paleta roxa. Minhas aulas virou Shelf, com "Continuar aula →" como ação principal e agendar/excluir recolhidos.
- `Shelf` ganhou a opção `lgCols`. Os testes concierge-tastes e professora-reviews foram atualizados.
- CI verde. Publicado com autorização do dono ("Publicar").
- **Deploy:** merge 00e5b1e; dpl_FW3kE8sn31ScXpQp8uR9uvwpPz2x. Rollback: dpl_8i5yhruYUP2dcASun4syfSNArW8i.

## 97. Trilha de aulas e acesso ilimitado do dono (#158), 08/12

- O dono mandou prints: a MIKA Professora recusou "aulas periódicas do intermediário ao avançado", e ele bateu no limite de 10 conversas.
- **Trilha de aulas:** `src/lib/learning/series.ts` e `lesson-series.tsx`. O pedido no chat abre o planejador, sem custo de IA. Cria de 2 a 12 sessões agendadas com o nível subindo. Aulas futuras só agendam as revisões 1/3/7 quando forem estudadas. Push cerca de 15 min antes (`kind=lesson`). O texto da aula agora fala com o aluno.
- **Dono:** `MYRYRA_OWNER_EMAILS`, com e-mail confirmado lido via service role. Sem limite diário e com plano Premium nas permissões. `support_admins` está vazio em PROD.
- **Migration** `push_lesson_kind` aplicada em HML e em PROD; constraint conferida. O dono autorizou com "Publicar", em resposta ao pedido "autorizo aplicar em produção e publicar #158", seguindo o padrão já usado em #149/#153.
- CI verde. **Deploy:** merge e3fe8ea; dpl_F3FLv5iJ5vgSErVjVGJTds7eJ7wB. Rollback: dpl_FW3kE8sn31ScXpQp8uR9uvwpPz2x.
- **Pendente com o dono:** cadastrar `MYRYRA_OWNER_EMAILS` no Vercel. A listagem veio truncada, então não foi possível confirmar a variável pelo nome. Depois de cadastrar, é preciso um novo deploy.

## 98. Redeploy para ler as variáveis novas, 08/12

- O dono disse que cadastrou as variáveis, menos as da Meta (WhatsApp): `MYRYRA_OWNER_EMAILS`, `COMPANION_PILOT_EMAILS`, `WEEKLY_EMAIL_ENABLED` e as do suporte por e-mail. Os valores não foram lidos.
- Redeploy do mesmo commit e3fe8ea: dpl_H4eHtskMthGfDkM5urbHFsKFa6Bb, promovido e conferido no domínio. Rollback: dpl_F3FLv5iJ5vgSErVjVGJTds7eJ7wB.

## 99. MIKA Companheira por áudio (#159), 08/12

- O dono testou a Companheira: a frase de risco mostrou o acolhimento e os botões do CVV/SAMU. Ele pediu para mandar e receber áudio e quis mais destaque para a entrada.
- **Mandar áudio:** botão 🎙️ (MediaRecorder, até 1 min) que chama `/api/myka/transcribe`. O MIME é normalizado para `audio/webm` ou `audio/mp4`. O texto transcrito passa pelo mesmo POST, com triagem de risco antes da IA.
- **Receber áudio:** `src/lib/voice/speak.ts` usa speechSynthesis em pt-BR, com voz feminina quando houver e sem ler emojis nem links. A resposta a um áudio é lida automaticamente, e cada resposta tem Ouvir/Parar.
- **Você:** "Só conversar com a MIKA" virou botão em destaque.
- CI verde. Publicado com autorização do dono ("Publicar").
- **Deploy:** merge 6e648a3; dpl_83zykyPGeWcCBdoiuWB5nY2xht2Q. Rollback: dpl_H4eHtskMthGfDkM5urbHFsKFa6Bb.

## 100. Melhorias 1, 2, 3 e 5 (#160–#163), 09/12

- O dono pediu "Publicar 1 ao 5".
- Para o item 4, decidiu: teste grátis de 7 dias com cartão no início, e 1 mês de Pro por indicação.
- **#160 E2E:** Playwright no CI (Pixel 7 + desktop).
  - A suíte pública roda sempre.
  - A suíte logada só roda com secrets de HML; há trava contra o projeto de PROD.
  - **Achado do E2E:** /mika-professora, /meus-gostos, /concurso e /retrospectiva abriam sem sessão. Agora há guarda de servidor (`RequireLogin`).
- **#161 Funil:** `myryra_owner_funnel`, só com contagens e executável só pelo `service_role`. Aplicada em HML. Página /dono só para `MYRYRA_OWNER_EMAILS`.
  - **A migration em PROD ainda não foi aplicada:** aguarda autorização explícita. Até lá, /dono mostra "Não foi possível carregar".
- **#162 Primeiro minuto:** grade de sonhos na Você para quem não tem jornada; cofrinho logo após criar a jornada de um sonho de dinheiro.
- **#163 Voz neural:** `/api/mika/voice` (OpenAI TTS, voz feminina pt-BR) com limite próprio e fallback para a voz do aparelho. Usada na Companheira e no Bom dia.
- **Item 4 (receita):**
  - O prêmio de indicação **já existe** desde 06/12: 1 mês de Pro quando o amigo conclui a 1ª missão, com limite de 12 por ano.
  - O teste com cartão **não é possível no fluxo atual**. Pela documentação do Asaas, se o cartão é informado depois da criação da assinatura, a cobrança é imediata. Seria preciso migrar para o Checkout do Asaas e validar no sandbox.
  - Pendente de decisão do dono.
- **Deploy:** merges fb481d8, 467301e, 76dc026 e fd5dcf7; dpl_7HqiqF2opWqbE4m7EKzPqxTHYjsE. Rollback: dpl_83zykyPGeWcCBdoiuWB5nY2xht2Q.

## 101. Reclamação de cliente: Criar prévia e login Google (#164), 09/12

- **Prévia:** a meta tinha mais de 12 semanas e a IA estava ligada, então a API de IA respondia 400 e o botão parecia não fazer nada.
  - Agora o app usa o plano automático completo e mostra uma mensagem explicando. Um 400 da IA também cai no plano automático.
- **Login:** os auth_logs mostram que a conta entrou na 2ª tentativa, segundos depois da primeira. Não houve erro do servidor.
  - O login ganhou um aviso para quem abre dentro de outro app (WhatsApp, Instagram, Facebook, WebView), e a mensagem de erro do Google ficou mais clara.
  - Nenhum dado pessoal foi registrado neste log.
- CI verde, incluindo E2E. Publicado com autorização do dono ("Publicar").
- **Deploy:** merge 085509d; dpl_GUk1fb3E87uXnKsCVZpKMRtZkzFb. Rollback: dpl_7HqiqF2opWqbE4m7EKzPqxTHYjsE.

## 102. Ritmo "1x por mês" (#165), 09/12

- Sugestão de usuário: opção mensal para sonhos de juntar dinheiro, como uma viagem.
- `createJourneyDraft` ganhou `cadence: "monthly"`. Gera um bloco por mês nas semanas 1, 5, 9…
  - Sonhos de dinheiro recebem a missão de parcela do cofrinho.
  - Sem data-alvo, o plano mensal cobre 6 meses.
  - O plano mensal usa o modelo automático; a IA continua só semanal.
- As APIs draft, ai-preview e confirm validam `cadence`.
- **Limitação:** "Replanejar" volta ao ritmo semanal, porque a cadência não é salva na jornada.
- CI verde, incluindo E2E. Publicado com autorização do dono ("Publicar").
- **Deploy:** merge 5ae7779; dpl_49VLpWwbouufZxtKYwswgfwL2abx. Rollback: dpl_GUk1fb3E87uXnKsCVZpKMRtZkzFb.

## 103. Boas-vindas da MIKA (#166), 09/12

- O dono não gostou da frase de boas-vindas do balão e escolheu o estilo "curta e calorosa".
- O texto agora é "Oi, {primeiro nome}! 💜 No que posso te ajudar hoje?". O nome vem da sessão.
- CI verde, incluindo E2E. Publicado com autorização do dono ("Publicar").
- **Deploy:** merge 29344da; dpl_7v1QGDm8jdQ4wAatxmopVi6yuzkC. Rollback: dpl_49VLpWwbouufZxtKYwswgfwL2abx.

## 104. Engajamento, memória editável, Decidir com a MIKA e preço-alvo (#167–#170) — 10/12/2026

- Autorização: "Publicar" (10/12 10:47) para as migrações em PROD e a publicação de #167–#170.
- PROD (qothgddrvrpeqsprslqk): migrações `engagement_autopilot` (coluna `myryra_journeys.autopilot`; kinds `companion` e `price_check` no push_log) e `price_watches` (tabelas `myryra_price_watches` e `myryra_price_checks`, RLS dono-only, sem acesso anon). Verificado após aplicar: RLS ligada, políticas presentes, anon sem select.
- HML: mesmas migrações aplicadas antes; RLS testada com dois usuários sintéticos em transação revertida (B não vê nem insere preço na meta de A).
- #167 check-in da MIKA às 20h (retorno após 2–10 dias ou conversa proativa consentida), piloto automático das missões atrasadas às 5h, medalhas por sequência de semanas.
- #168 memória da MIKA editável; uso em aulas e planejamento só com aceite explícito (+18 e consentimento).
- #169 Decidir com a MIKA no Resolve (risco → CVV/SAMU primeiro; nunca decide pela pessoa; sem recomendação de investimento).
- #170 preço-alvo da passagem: registro manual, tendência, link Google Voos, lembrete às quartas 12h. Nenhum preço é buscado automaticamente (exigiria API paga).
- #170 conflitava com #167/#169; refeito sobre a base atualizada, CI verde, merge.
- Deploy: dpl_5MyR6ZmW51GWhtbYAxYXEX9CeMNn (commit 9c030b1) promovido e confirmado em www.myryra.com. Rollback: dpl_7v1QGDm8jdQ4wAatxmopVi6yuzkC.

## 105. Rotinas da MIKA (#171) — 12/12/2026

- Autorização: "Publicar" (12/12 10:23) para a migração em PROD e a publicação de #171.
- PROD: migração `routines` (tabelas `myryra_routines` e `myryra_routine_runs`, RLS só leitura pelo dono, sem insert/update/delete para authenticated, sem acesso anon; kind `routine` no push_log). Verificado após aplicar.
- HML: mesma migração; RLS testada com dois usuários sintéticos em transação revertida.
- /rotinas com 8 rotinas prontas (horário 5h–22h, dia nas semanais); escrita só via /api/mika/routines (limite Free 3 quando BILLING_ENTITLEMENTS_ENABLED); execução no dispatcher, 1x/dia por rotina (registro antes da ação), sem IA; "Montar minha semana" cria lista em plans/tasks.
- Deploy: dpl_6FWqJ5MR9ofA5Hp2BDJWViqqPuzM (commit 5180374) promovido e confirmado em www.myryra.com. Rollback: dpl_5MyR6ZmW51GWhtbYAxYXEX9CeMNn.

## 106. MIKA conhece as Rotinas e as funções do app (#172) — 12/12/2026

- Motivo: na conversa, o dono pediu para "automatizar a Alexa" e "fazer um agente"; a MIKA não conhecia as Rotinas e respondeu de forma genérica.
- Regras da companheira: conhece Rotinas, os cinco planetas e o Cofrinho; pedido de agente/automação → Rotinas da MIKA; Alexa e outros aparelhos → diz que a MYRYRA não os controla e oferece Rotinas + agenda no celular.
- Resposta pode trazer um botão de atalho, escolhido de uma lista fixa no servidor (validado de novo no cliente); nunca em resposta com risco. Sem migração.
- Autorização: "Publicar" (12/12 12:21). Deploy: dpl_FsEKEpn7cFNyuR1qZYwF4Cfvqsog (commit 703aef6) promovido e confirmado em www.myryra.com. Rollback: dpl_6FWqJ5MR9ofA5Hp2BDJWViqqPuzM.

## 107. A MIKA cria rotinas personalizadas (#173) — 12/12/2026

- Motivo: em Pedidos e suporte, "criar um agente para a Alexa" virou uma aula; o dono quer que a MIKA crie o agente.
- PROD: migração `routines_custom` (template `personalizada`; colunas `title` e `message` com checagem; modelos continuam únicos por índice parcial; personalizada exige nome e mensagem). Testada antes em HML com usuário sintético em transação revertida.
- Roteador de Pedidos e suporte: nova rota `routine` (nome, mensagem, horário, dia) com botão "Criar e ligar esta rotina"; Alexa → diz que a MYRYRA não controla aparelhos e cria a rotina no celular. /rotinas: "Suas rotinas" (criar, ligar/desligar, apagar; até 10). Dispatcher envia a mensagem no horário.
- Autorização: "Publicar" (12/12 17:26). Deploy: dpl_3azGvZeTLxzbh94jhDdABJFhkLd8 (commit 37ed2c6) promovido e confirmado em www.myryra.com. Rollback: dpl_FsEKEpn7cFNyuR1qZYwF4Cfvqsog.

## 108. Atalhos em carrossel e rotinas explicadas (#174) — 12/12/2026

- Motivo (prints do dono): atalhos do Você quebravam em duas linhas no computador; a rotina "Alexa" criada pela MIKA não dizia o que faria nem como configurar.
- Atalhos: uma linha em carrossel, com setas e borda esmaecida no computador.
- Rotinas: pedido vago → a MIKA pergunta o que lembrar e quando; mensagem = texto que chega no celular (descrições do tipo "Aqui está uma rotina" são barradas); card com "O que vai acontecer", prévia da notificação, ligar avisos e "Testar agora" (POST /api/mika/routines/test: só rotinas do próprio dono, 1x/min, aparelhos do próprio dono). /rotinas mostra a mensagem e "Testar agora". Sem migração.
- Autorização: "publicar" (12/12 17:57). Deploy: dpl_Hr3GGyEWaf6bzy1kjvZiNvupX5qU (commit 91ea656) promovido e confirmado em www.myryra.com. Rollback: dpl_3azGvZeTLxzbh94jhDdABJFhkLd8.

## 109. Pedidos prontos (#175) e rotinas inteligentes (#176) — 12/12/2026

- #175: em pedido vago, a MIKA mostra até 3 pedidos prontos para tocar (texto puro, sem links) e não repete a explicação.
- #176: rotina personalizada "Inteligente": na hora marcada a MIKA lê dados da própria pessoa (missões, sonhos, cofrinho, preço-alvo; memória só com aceite), executa o pedido e envia o resultado; resultado completo no histórico. Execução reservada antes da IA (liberada se falhar), 4 em paralelo, 12 por chamada; dispatcher com maxDuration 60. Limite de inteligentes ligadas: Free 1, Pro 5, Premium 10 (3 com limites de plano desligados). Pedido com risco recusado com indicação do CVV; saída verificada antes do envio. "Rodar agora" mostra a prévia na página.
- PROD: migração `routines_smart` (coluna mode, mensagem até 400, inteligente só em personalizada, runs.detail até 1500). Aplicada antes em HML.
- #176 conflitou após o merge de #175; refeito sobre a base atualizada, CI verde, merge.
- Autorização: "autoriazado" (12/12 18:32). Deploy: dpl_4JB1BCctpZYbWh9pPKwLbUxKCxkB (commit ac75af5) promovido e confirmado em www.myryra.com. Rollback: dpl_Hr3GGyEWaf6bzy1kjvZiNvupX5qU.

## 110. Fechamento do app: funil do dono, limpeza do GitHub, ajustes e teste grátis — 13/12/2026

- Autorização: "Autorizado seguir com" itens 1, 2, 3, 4, 9 e 10 (13/12 12:01).
- 1) PROD: função `myryra_owner_funnel` aplicada (#161). Verificado: anon e authenticated não executam; service_role executa; retorno no formato esperado.
- 2) Limites de plano: já estavam ligados em produção (BILLING_ENTITLEMENTS_ENABLED=true); nada alterado.
- 9) GitHub: 35 PRs de rascunho antigos fechados com comentário (branches mantidos). Mantidos abertos: #145 (WhatsApp), #94, #91, #90, #83 (app Android e base de HML). Issues fechadas com comentário: #19, #22, #26, #56, #61, #89. #64 fechada por engano e reaberta com correção (captura de ideias ainda não existe).
- 3 e 10) PR #177 (não publicado): replanejar mantém cadência mensal; prévia com IA tolerante a semana incompleta; "indique um amigo" passa a qualificar na assinatura paga (não teste); textos da MIKA corrigidos (diziam que os planos pagos ainda não podiam ser contratados). Migração referral_on_subscription aplicada em HML.
- 4) PR #178 (não publicado): teste grátis de 7 dias com cartão via Asaas Checkout, desligado por padrão (BILLING_TRIAL_ENABLED). Migração billing_trial aplicada em HML e testada. No Vercel, só no preview do branch: BILLING_TRIAL_ENABLED=true, BILLING_CHECKOUT_ENABLED=true, ASAAS_ENVIRONMENT=sandbox (variáveis sem segredo).

## 111. Publicação do #177 — 13/12/2026

- Autorização: "PUBLICAR E FEITO" (13/12 12:29).
- PROD: migração `referral_on_subscription` (indicação qualifica com assinatura Pro/Premium paga, status active).
- Deploy: dpl_H9v6mcKHdS8SeCnbjKHcNLTpTqkJ (commit 88b9387) promovido e confirmado em www.myryra.com. Rollback: dpl_4JB1BCctpZYbWh9pPKwLbUxKCxkB.
- Preview do #178 (teste grátis, sandbox) refeito com as variáveis do branch: dpl_CoghQ7EtnEExWJzTSeRzdLtiGcBy.

## 112. Search Console e e-mails do suporte (Resend) — 13/12/2026

- Google Search Console: propriedade de domínio myryra.com verificada por TXT na HostGator (feito pelo dono); sitemap https://www.myryra.com/sitemap.xml processado (13 páginas). Conferido: sitemap responde 200; sem firewall customizado.
- Suporte por e-mail: e-mail do domínio fica no Titan (HostGator); MX não alterado. Resend Inbox com endereço de recebimento; Titan encaminha support@myryra.com para ele (cópia mantida). Importação do Gmail pessoal na caixa do suporte desligada pelo dono, para a MIKA não responder e-mails pessoais. Webhook do Resend (email.received) → /api/support/email-inbound; RESEND_INBOUND_WEBHOOK_SECRET cadastrada pelo dono em Production (valor não visto).
- Redeploy para valer a variável: dpl_FAxPs9HqpPk3A5jJ4qTzMzgBj352 (commit 88b9387) promovido e confirmado. Rollback: dpl_H9v6mcKHdS8SeCnbjKHcNLTpTqkJ.

## 113. Backlog (#179) e ícone da MIKA (#180) — 13/12/2026

- Autorização: "publicar" (13/12 15:31).
- PROD: migrações `ideas` (myryra_ideas, RLS dono-only, 4 políticas, sem acesso anon) e `journeys_no_physical_delete` (drop da policy journeys_delete_owner; revoke DELETE de anon/authenticated). Verificado após aplicar: authenticated sem DELETE em journeys; ideias com RLS e sem anon. Ambas testadas antes em HML com usuários sintéticos (DELETE bloqueado; arquivar e restaurar ok; B não vê ideias de A).
- #179: Lixeira de jornadas com Restaurar; /ideias; link para adicionar ao Google Agenda sem conectar; seção Google com Agenda e Google Tasks; dica Outlook/iPhone via ICS. Issues fechadas: #58, #64, #86, #87 (não planejada), #88; #12 atualizada (Todoist e Outlook OAuth dependem de credenciais do dono).
- #180: ícones do app e do site trocados do "M" para a MIKA (192/512, maskable, apple-icon, favicon, myryra-logo); icon.svg removido. Primeiro build falhou no favicon (ICO com PNG); refeito como BMP.
- Deploy: dpl_Bq4bLGMz5fdNRLw4exKzhdFTGDVM (commit 341d194) promovido e confirmado; manifest.webmanifest em produção com os novos ícones. Rollback: dpl_FAxPs9HqpPk3A5jJ4qTzMzgBj352.
- Play Store: ficha (textos) e imagem de destaque 1024×500 entregues ao dono; aguardando D-U-N-S para a conta de organização.

## 114. Ícones redondos da MIKA (#181) — 13/12/2026

- Autorização: "pode subir" (13/12 15:45).
- Ícones 'any' 192/512, favicon e myryra-logo redondos com fundo transparente; maskable 512 continua quadrado cheio (o Android recorta); novo public/play-store-icon-512.png (quadrado cheio) para a ficha da Play; docs/ANDROID_PLAY_LAUNCH.md atualizado. Sem migração.
- Deploy: dpl_36RH4kHFo7MJRhXBY7j7WDvfhpSE (commit ecd1a93) promovido e confirmado. Rollback: dpl_Bq4bLGMz5fdNRLw4exKzhdFTGDVM.

## 115. MYRYRA em inglês — fase 1 (PR #182) — 15/12/2026
- Autorizado pelo dono ("Vamos seguir"). PR #182 mergeado (squash 7c18863), CI verde (quality, e2e, myka-regression).
- Produção: dpl_3acfEuRH4GEAie84epPEM97bxbWe promovido em www.myryra.com. Rollback: dpl_36RH4kHFo7MJRhXBY7j7WDvfhpSE.
- Seletor Português/English (cookie myryra_lang + metadado da conta). Telas: menu de planetas, Você, login, Planos, Minha assinatura, Rotinas, caixa da MIKA.
- MIKA responde em inglês (suporte, companheira, professora, decidir, prévia de jornada, rotinas inteligentes). Sem migração de banco.
- Verificação: /login 200 com seletor; nenhum erro de runtime nos 15 min seguintes.
- Pendente (fases 2–3): Planeja, Ensina, Organiza, Resolve por dentro; áudio de bom dia; e-mails; Termos/Privacidade; preços em dólar (Paddle em avaliação).

## 116. Inglês fase 2 + melhorias do feedback de usuário (PRs #183–#187) — 15/12/2026
- Autorizado pelo dono ("Publicar a 183, 184, 185, 186 e 187"). Merge na ordem #183 → #184 → #185 → #186 → #187 (squash). #185–#187 foram refeitos sobre a base nova; conflitos só no dicionário en.ts (união das chaves, sem duplicatas). CI verde em cada PR antes do rebase; testes locais verdes após.
- Produção: dpl_KYFi4pQqbwLobhagy4WqgfYGPaej (commit 55c40f6) em www.myryra.com. Rollback: dpl_3acfEuRH4GEAie84epPEM97bxbWe.
- #183 inglês dentro dos planetas; #184 anotar em 1 campo no Você (tipo detectado localmente, sem IA; fila offline + página offline com anotação; atalho "Anotar" no PWA); #185 Resolve só com Peça à MIKA; #186 criar sonho em 3 passos com toques; #187 Ensina abre em "Aprender para a sua jornada".
- Verificação: manifest com atalho Anotar; nenhum erro de runtime nos 10 min seguintes. Sem migração de banco.
- Pendente: escolha de paleta de cor (A areia/coral, B grafite/laranja, C verde-água); significado do 1618 na medalha; integração Paddle (aguarda chaves e preços em USD).

## 117. Cores do app escolhidas pelo usuário (PR #188) — 15/12/2026
- Autorizado pelo dono ("Publicar"). PR #188 mergeado (squash 65b8ccc), CI verde.
- Produção: dpl_BDhXMwqX28E7njhoCNmtLdy1Hkcq em www.myryra.com. Rollback: dpl_KYFi4pQqbwLobhagy4WqgfYGPaej.
- 4 opções: MYRYRA (padrão), Areia e coral (claro), Grafite e laranja, Verde-água. Seletor em Você e no Organiza → Conta; salvo no aparelho (localStorage myryra:theme), aplicado antes da pintura por script no layout. CSS gerado por scripts/gen-themes.py.
- Verificação: /login 200 com o script de tema; nenhum erro de runtime em 10 min. Sem migração de banco.

## 118. Paleta Areia: quadros escuros legíveis (PR #189) — 15/12/2026
- Autorizado pelo dono ("Publicar"), após print mostrando quadros ilegíveis na Areia. PR #189 mergeado (squash 6b29bb5), CI verde.
- Produção: dpl_EYpChEyVE7tFjBUgp6LVWXUF8Spq em www.myryra.com. Rollback: dpl_BDhXMwqX28E7njhoCNmtLdy1Hkcq.
- Causa: fundos com cor fixa (bg-[#hex], inclusive com /opacidade) não eram remapeados. O gerador (scripts/gen-themes.py) agora varre todas as cores fixas escuras do código; na Areia viram pastel da mesma cor (ou creme/areia), nas escuras viram fundo/cartão da paleta.
- Verificação: nenhum erro de runtime em 10 min. Sem migração de banco.
- Em paralelo: branch feat/whatsapp-20261215 com a MIKA no WhatsApp refeita sobre a base atual (não publicada; aguarda Meta).

## 119. MIKA no Telegram (PR #190) — 17/12/2026
- Autorizado pelo dono ("publicar"). Bot @MyryraMikaBot criado pelo Claude no BotFather (navegador do Claude, login do dono por QR); token, username e segredo do webhook cadastrados pelo dono direto na Vercel (Production). Conferidos só os nomes.
- PROD DB: migrações whatsapp, telegram e chat_links_no_anon (6 tabelas, RLS ligado; autenticado só lê/remove o próprio vínculo; códigos e mensagens só no servidor; anon sem acesso). Testado antes no HML com usuários sintéticos (rollback).
- PR #190 mergeado (squash 38e028e), CI verde. Produção: dpl_4giv5dR2oBwUARGYCwmMk23GGSJo. Rollback: dpl_EYpChEyVE7tFjBUgp6LVWXUF8Spq.
- Cérebro único da MIKA para WhatsApp e Telegram (src/lib/mika-chat/core.ts). Telegram só para contas de dono até TELEGRAM_PUBLIC=true. PR #145 fechado (substituído). Pedido de revisão da Meta em análise desde 16/12.
- Pendente: dono clicar "Ligar o Telegram" em /dono e testar; chamada/CTA do Telegram no app.

## 120. Chamada do Telegram (PR #191) — 17/12/2026
- Autorizado pelo dono ("publicar"). PR #191 mergeado (squash 34df7da), CI verde.
- Produção: dpl_2zAgVYGWztwQGm9pbyiLQ7CGGKvC em www.myryra.com. Rollback: dpl_4giv5dR2oBwUARGYCwmMk23GGSJo.
- Cartão "Faça seus comandos da MIKA pelo Telegram" no Você (abaixo do Anotar; some quando conectado; "Agora não" = 14 dias), atalho ✈️ Telegram no menu do computador, QR code gerado localmente (src/lib/qr.ts, validado com OpenCV). Mesma regra do bot: só para o dono até TELEGRAM_PUBLIC=true.
- Verificação: nenhum erro de runtime em 15 min. Sem migração. Vínculos do Telegram em produção: 0 (dono ainda não ligou o webhook/testou).

## 121. Telegram: botão para abrir no celular + status (PR #192) — 17/12/2026
- Dono relatou que o Start do bot não ia. Causa provável: abrir o Telegram automaticamente após gerar o código é bloqueado no celular. Agora há botão real "Abrir a MIKA no Telegram". Painel do dono ganhou "Ver status" (checagem sim/não das chaves e getWebhookInfo, sem segredos).
- Autorizado ("publicar"). PR #192 mergeado (squash 941866e), CI verde. Produção: dpl_5kchoTqqsPyQWic1HV5Cu137maVu. Rollback: dpl_2zAgVYGWztwQGm9pbyiLQ7CGGKvC. Nenhum erro de runtime em 10 min.

## 122. Telegram liga o webhook sozinho (PR #193) — 17/12/2026
- Bot não respondia: nenhuma mensagem chegava (webhook não registrado; passo manual em /dono não feito). Agora o POST de conectar chama ensureWebhook (getWebhookInfo; setWebhook se faltar).
- Autorizado ("autorizo"). PR #193 mergeado (squash f207fca), CI verde. Produção: dpl_AaGU35tdPLxh6VMjvjeiM3rN3jsn. Rollback: dpl_5kchoTqqsPyQWic1HV5Cu137maVu. Nenhum erro de runtime em 10 min.
