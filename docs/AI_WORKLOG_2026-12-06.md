# MYRYRA — registro de trabalho da IA, 06/12/2026

Continuação do `docs/AI_HANDOVER_2026-12-06.md` (branch `docs/ai-handover-20261206`, commit b0efcb4).
Status usa a escala do handover: **implementado → testado tecnicamente → homologado funcionalmente → publicado**.
Nada nesta entrega foi publicado nem homologado.

## 1. Reconciliação handover × realidade (verificado em 06/12 ~00h50 BRT)

| Item do handover | Verificado | Resultado |
|---|---|---|
| Branch Android `fix/android-sdk54-stability-20261204` head a867dcf, pai bbbe808 | `git log` remoto | **Confere** |
| `main` | e64d4b2 (30/11) "synchronize verified production migration" | Branches MVP2/MVP3/Android **não** mergeadas em main |
| CI Android validou a branch de estabilidade | `.github/workflows/mobile-validation.yml` | **Divergente**: o workflow só disparava em push para `feat/myryra-mvp1-billing-foundation`. Os commits de 04–06/12 nunca passaram pelo CI. Corrigido nesta entrega |
| Fallback de API `https://www.myryra.com` (risco HML→PROD) | `mobile-api.ts`, `.env.example` | **Confere e agravado**: `.env.example` nem declarava `EXPO_PUBLIC_MYRYRA_API_URL`. Corrigido |
| "Envio do chat mostrou Confirme seu segundo fator" | `src/lib/supabase/request-client.ts` × `App.tsx` | **Causa raiz identificada no código** (ver 2.1) |
| Draft perdido na troca de token | `App.tsx` | **Confirmado**: o gate comparava `verifiedToken === access_token`, então todo refresh de token desmontava a `MobileHome`. Trocar de aba também desmontava o chat. Corrigido |
| Professora mobile só lista, não cria | `MikaTeacherScreen.tsx` × `/api/mika/lessons/sessions` | **Confere, com divergência de contrato** (ver 2.3). Não corrigido nesta entrega |
| FAIL 27: missão concluída sem avaliação credita MYRA | Supabase PROD `qothgddrvrpeqsprslqk` (somente leitura) | O trigger `myryra_validate_mission_completion` exige política, exercício atribuído e avaliação aprovada com nota mínima no último exercício. O ledger tem `ON CONFLICT (source_mission_id)`, que impede crédito duplicado. **Proteção presente em PROD. Falta regressão em HML** |
| Supabase HML | `list_branches` | **Todas as branches de preview estão em `MIGRATIONS_FAILED`** (mvp1-event, mvp2-finance, mika-insights, support-security, mvp3-agent). Bloqueia a regressão SQL em HML |
| Segurança Supabase | advisors | Nenhuma tabela pública sem RLS. 19 tabelas com RLS e sem policy (tabelas internas: billing, asaas, outbox, quotas, `public.VYRA` legada), o que significa negar tudo ao cliente: esperado, mas deve ser revisado. 4 funções `SECURITY DEFINER` executáveis por `authenticated` (`mika_consume_ai_quota`, `myka_confirm/cancel_task_item`, `myryra_accept_legal_document`): revisar se validam `auth.uid()`. Proteção contra senha vazada (HIBP) **desativada** no Auth |
| Vercel | — | **Não verificado**: não há conector Vercel nesta sessão |

## 2. Decisões técnicas

### 2.1 MFA no app nativo
- **Fato**: `authenticateRequest` (backend) é *fail-closed* para bearer: exige o claim verificado `aal === "aal2"` de **todo** usuário, inclusive quem não tem fator cadastrado. O app só exigia o segundo fator quando `nextLevel === "aal2"`, ou seja, quando o usuário já tinha TOTP. Resultado: a Home abria e toda chamada à API retornava 403 `MFA_REQUIRED`.
- **Decisão**: alinhar o cliente à política do servidor (o app exige AAL2 antes de mostrar telas autenticadas). **Não** afrouxar o backend, conforme a governança: "não alterar RLS/MFA para contornar erros".
- **Consequência**: usuário sem TOTP precisa cadastrá-lo. Antes, o app mandava cadastrar na web. Agora o cadastro TOTP é feito no próprio app (`mfa.enroll` + `challengeAndVerify`, QR via `react-native-svg`, chave copiável e deep link `otpauth://`). Fatores não verificados abandonados do próprio usuário são removidos antes de um novo cadastro.
- **A confirmar com o produto**: se a exigência de AAL2 para todos no mobile é a política desejada. Se não for, a mudança correta é no backend, com decisão explícita.

### 2.2 Sessão e rascunho
- O gate passou a usar o usuário verificado (`verifiedUserId`), não o token. O refresh de token do mesmo usuário revalida em segundo plano, sem desmontar a Home.
- Troca de usuário sempre passa pela verificação bloqueante. Um erro transitório na revalidação de usuário já verificado mantém a tela (o backend continua exigindo aal2). Um `aal1` explícito revoga o acesso.
- O rascunho e o anexo do chat ficam em memória, por usuário (`draft-store.ts`), e são limpos no logout. Nada vai para disco.
- Não há reenvio automático depois do MFA (operação não idempotente). O texto fica preservado e o usuário toca em Enviar.

### 2.3 Professora (pendente, P0)
`/api/mika/lessons/sessions` usa `createClient()` (somente cookie), exige `journeyId` e só aceita aulas ligadas a uma jornada ativa. O mobile chama sem `journeyId` e com bearer. Para o mobile criar aulas é preciso:
1. passar `authenticateRequest` nas rotas `/api/mika/lessons/*` (mantendo aal2 e o aceite legal);
2. definir o produto: aula livre (branch `feat/mika-professora-aulas-livres-19`) ou aula ligada a jornada;
3. reconciliar as branches `fix/mika-professora-hml-20261203` e `feat/mvp2-professora-journey-myra-26`, que não estão em main.

Não implementado aqui para não divergir das branches Professora em andamento.

### 2.4 Outras
- Erros da API tipados (`MobileApiError.code`); nada mais compara texto de mensagem. As mensagens visíveis foram mantidas.
- Sem fallback de produção para a URL da API (exceção `CONFIG` visível).
- Selo de versão (`BuildBadge`: versão · commit · ambiente · host da API) na tela de login, na tela de MFA e em Meu perfil.
- CI: `mobile-validation.yml` passa a rodar em `fix/android-**`, `feat/android-**` e PRs de `apps/mobile`, com o passo `npm test`. O preview APK injeta `EXPO_PUBLIC_APP_COMMIT` e `EXPO_PUBLIC_APP_ENV=hml`.

## 3. Testes executados (evidência)

Ambiente: sandbox Linux, Node v22.23.5, sem acesso ao registry npm (`npm ci` falhou: proxy). Por isso **não** foi possível rodar `npm run typecheck`, `expo-doctor`, `expo install --check` nem `expo export` do app completo.

| Teste | Resultado |
|---|---|
| `npm test` (node:test): 19 casos (gate AAL2, troca de usuário, refresh, erro transitório, enroll/verify, erros tipados, URL sem fallback, isolamento de drafts) | **19/19 pass** |
| `tsc --strict` nos módulos puros (`auth-gate`, `api-errors`, `draft-store`) | **OK** (TS 7.0.2 global, não o 5.9 do projeto) |
| Validação YAML dos workflows alterados | OK |
| CI `MYRYRA Android validation` (commits e2637f5 e d44ae31, push + PR #90): `npm install`, `expo install --check`, `npm run typecheck`, `npm test`, `expo export --platform android` | **success** em todos os passos |
| CI `MYRYRA regression checks` | **success** |
| CI `MVP1 Quality and Security` | **failure em `npm run lint`, apenas em erros que já existiam** em arquivos não alterados nesta entrega: `AgendaScreen.tsx:67` (função impura no render), `MikaTeacherScreen.tsx:44` (setState no effect), `MikaWelcome.tsx:12` (ref no render), `require()` de imagens em `LoginExperience.tsx:59`, `MikaWelcome.tsx:53` e `MobileHome.tsx:81`. Os 3 erros introduzidos pela primeira versão desta entrega foram corrigidos em d44ae31. Esse gate também não passava antes, porque o ESLint da raiz (regras Next) verifica `apps/mobile` |
| Teste funcional em aparelho | **Não executado** |

## 4. Pendências e bloqueios

1. Push e PR funcionaram (draft PR #90, base `fix/android-sdk54-stability-20261204`). Vercel não está acessível nesta sessão: os previews/deploys não foram conferidos.
2. Destravar o gate de lint: (a) override do ESLint para `apps/mobile` permitindo `require()` de assets (padrão React Native); (b) refatorar os 3 componentes antigos com erros de react-hooks. Precisa de reteste visual depois.
3. Homologação no aparelho (Expo Go ou preview APK HML), roteiro:
   - usuário **sem** TOTP: login → cadastro do autenticador → Home → enviar chat (não pode retornar 403);
   - usuário **com** TOTP: login → código → Home;
   - deixar o app em segundo plano por mais de 1 h ou forçar refresh com rascunho e anexo: o rascunho continua lá;
   - trocar de aba Início ↔ MIKA: o rascunho continua lá;
   - logout e login com outro usuário: rascunho vazio;
   - remover `EXPO_PUBLIC_MYRYRA_API_URL`: erro visível "API MYRYRA nao configurada";
   - conferir no selo de versão o commit e o host esperados.
4. Travamento Expo Go "Bundling 100%": sem logs, sem hipótese nova. Próximo passo é capturar `adb logcat` / Metro e, se persistir, avaliar development build EAS.
5. Professora mobile (2.3), Finance P0, aceite LGPD e regressão web: próximos blocos.
6. Supabase HML: recuperar as branches `MIGRATIONS_FAILED` antes da regressão SQL (FAIL 27 e RLS de dois usuários).
7. Segurança: revisar as 4 funções `SECURITY DEFINER` e ativar a proteção contra senha vazada (ação no painel, em PROD, com aprovação).
