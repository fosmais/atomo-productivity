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

## 123. MIKA no chat cria conteúdo na hora (PR #194) — 17/12/2026
- Problema (teste do dono no Telegram): "crie o meu treino" virava tarefa "Criar treino".
- Correção: novo route "content" em src/lib/mika-chat/core.ts (Telegram e WhatsApp). Pedidos para criar/escrever algo agora (treino, receita, lista, roteiro, mensagem) recebem o conteúdo completo; treino com aquecimento + aviso de segurança e link para virar jornada; "anotar …" para guardar. max_output_tokens 400 → 900.
- Teste novo em tests/mika-telegram.test.cjs; CI verde.
- Publicado com autorização do dono ("Publicar"): merge 97bf5fe, deploy dpl_J9ecyNsUsL86RnBJjovGHbPHZyFH promovido; www.myryra.com servindo; sem erros de runtime. Rollback: dpl_AaGU35tdPLxh6VMjvjeiM3rN3jsn.

## 124. Auditoria de segurança pré-entrega (PR #195) — 17/12/2026
- Escopo: 120 rotas de API (auth, webhooks, cron, OAuth state, redirects), banco PROD (RLS em todas as tabelas, nenhuma policy anon/public ou "true", funções SECURITY DEFINER com auth.uid() e search_path fixo, storage privado por dono), segredos no repo e histórico (nada), CI (tsc, lint, build, npm audit high, 489 testes), erros de produção 7 dias (3 isolados, já tratados), links internos (nenhum quebrado).
- Correções: headers (CSP frame-ancestors/base-uri/object-src/form-action, X-Frame-Options, nosniff, Referrer-Policy, Permissions-Policy, sem X-Powered-By); limite de 12 tentativas/h por remetente não conectado no código de 6 dígitos (Telegram/WhatsApp); segredo do worker financeiro comparado em tempo constante. Revisão independente: ajustes aplicados (sem bloqueio global, sem exigir tamanho mínimo do segredo).
- Publicado com autorização do dono ("publicar"): merge c09d9c6, deploy dpl_BXrmEKtaKjC4Vp8is8gu2hd2APS7; headers confirmados em www.myryra.com; sem erros de runtime. Rollback: dpl_J9ecyNsUsL86RnBJjovGHbPHZyFH.
- Pendências do dono: ativar proteção de senha vazada (Supabase Auth) e alertas Dependabot (GitHub). Opcional pós-entrega: revogar grants de escrita do anon (RLS já bloqueia).

## 125. Lembretes no app e no Telegram (PR #196) — 17/12/2026
- Pedido do dono: lembretes de atividades, de voltar para a MIKA, tarefas paradas, agenda do dia — no app e no Telegram.
- Despachante (pg_cron a cada 5 min): todo aviso vai por push e para o chat do Telegram vinculado (reminders=true); agenda às 7h (silêncio em dia vazio); lembretes configurados nos compromissos (antes só in-app) marcados como enviados ao chegar; "começa em 15 min"; às 20h no máximo 1 toque (sonho, tarefas paradas 3/7/14 dias, ou volta geral). Chat: "parar lembretes" / "ativar lembretes" / /lembretes.
- Migração 20261217180000_reminders_everywhere aplicada em HML e, com autorização do dono ("publicar"), em PROD: novos tipos no log (mantido 'trial'), coluna reminders (default true) nos vínculos Telegram/WhatsApp, índice de lembretes pendentes. Verificado: RLS ligado, anon sem acesso, authenticated sem update na coluna.
- Deploy dpl_5YQm8bfrcM3DG7kCfR835BvenoeZ (merge 5675df3) promovido; execuções do cron 18:25 e 18:30 UTC retornaram 200 com o novo formato; sem erros de runtime. Rollback: dpl_BXrmEKtaKjC4Vp8is8gu2hd2APS7.

## 126. Paddle (pagamentos internacionais) — configuração — 17/12/2026
- Código: PR #197 (checkout overlay US$, webhook assinado, cancelamento por provedor, seletor de moeda). CI verde. Migração 20261217200000_paddle_provider aplicada só em HML. NÃO publicado (aguarda "publicar").
- Painel Paddle (conta live, autorizado pelo dono "pode criar"): produtos MYRYRA Pro (pro_01ma2n5mjajvcrsxnh66x5mgt4) e MYRYRA Premium (pro_01ma2n69jh41j1tvs526ff0jds), categoria SaaS; preços USD recorrentes (qtd máx 1): Pro mensal 7,99 pri_01ma2n7h0aynr3ghvxt6ww1dfd, Pro anual 79,90 pri_01ma2n8fekhh5qbyjg9ezyezbe, Premium mensal 12,99 pri_01ma2n9ezx7s4ezpeprwst881s, Premium anual 129,90 pri_01ma2na3z1vkmfx4ywvxjpez0b. Destino webhook https://www.myryra.com/api/billing/paddle/webhook (9 eventos subscription.* + transaction.completed, Platform+Simulation). Domínio myryra.com enviado para aprovação (aguarda conclusão do cadastro da conta Paddle).
- Vercel Production (não secretos, plain): PADDLE_ENV=production e os 4 PADDLE_PRICE_*. Pendentes com o dono (Sensitive): PADDLE_API_KEY, PADDLE_NOTIFICATION_WEBHOOK_SECRET, PADDLE_CLIENT_TOKEN; e PADDLE_CHECKOUT_ENABLED=true por último.
- Sandbox exige login separado; seguimos na conta live.

## 127. Publicação Paddle + Política de Reembolso (PRs #197 e #198) — 17/12/2026
- Autorizado pelo dono ("publicar"). Migração paddle_provider aplicada em PROD (provider 'paddle' em billing_subscriptions e billing_webhook_events).
- #198 (/reembolso, merge 801820f) e #197 (Paddle, rebase com união de chaves em en.ts, CI verde, merge 514b398). Deploy dpl_6MegqKcdTbhZNbBbyDmwjr6fqkeX promovido. Verificado: /reembolso 200 em www.myryra.com; /api/billing/paddle/config 200 com enabled=false (falta chaves); headers com payment liberado só para buy.paddle.com; sem erros de runtime. Rollback: dpl_5YQm8bfrcM3DG7kCfR835BvenoeZ.
- Paddle: domínio myryra.com com status "Changes needed" (motivo enviado por e-mail ao dono). Reenvio NÃO feito: exige confirmar as mudanças pedidas no e-mail. Cadastro "Get verified" pendente; nenhuma API key criada ainda.
- Observação: /api/billing/paddle/config é pré-renderizado no build; trocar variáveis Paddle exige nova publicação (já necessário para as chaves).

## 128. Paddle: chaves na Vercel, republicação e diagnóstico (PR #199) — 17/12/2026
- Dono criou no painel Paddle (formulários preparados por mim, sem eu ver valores): API key "MYRYRA servidor" (subscription read/write, sem expiração) e client-side token "MYRYRA site"; copiou o segredo do webhook. Colou na Vercel Production: PADDLE_API_KEY, PADDLE_CLIENT_TOKEN, PADDLE_NOTIFICATION_WEBHOOK_SECRET (tipo encrypted; recomendado recriar como Sensitive) e PADDLE_CHECKOUT_ENABLED.
- Republicação autorizada ("publicar"): dpl_6UqMf3Wzn1vs76SSSE7xuBEdjzzR — config seguiu enabled=false.
- PR #199 (autorizado "publicar 199", merge edcabc8): normaliza valores (espaços, aspas, TRUE/1), confere chave live x PADDLE_ENV, /config dinâmico (connection), GET /api/billing/paddle/status só para o dono com booleanos. Deploy dpl_3opwb1dhdeUynjKoM1oorvpmXEQS promovido; sem erros; config ainda enabled=false → aguardando o dono abrir o diagnóstico logado. Rollback: dpl_6UqMf3Wzn1vs76SSSE7xuBEdjzzR.

## 129. Google Play Console + nova frase (PRs #200, #201 abertos) — 17/12/2026
- Frase escolhida pelo dono: "Seu sonho, com data marcada." — PR #200 (CI verde, NÃO publicado). PR #201: permissão do microfone do app Android dizia "MYKA" → MIKA (CI verde, NÃO mesclado).
- Doc "MYRYRA na Google Play — ficha da loja" criado (textos da loja, segurança dos dados, classificação, imagens, passos).
- Conta Play Console criada pelo dono (organização, conta support@myryra.com, ID 8218426779146425679, nome público MYRYRA, perfil de pagamentos MYRYRA TECNOLOGIA LTDA, D-U-N-S 325407937). Eu preenchi formulários não sensíveis (nome público, site, tamanho 1-10, telefone fornecido pelo dono, experiência, planos de apps: 1 app, assinaturas, nenhuma categoria especial, idioma pt-BR); dono fez perfil de pagamentos, e-mails/códigos, termos e pagamento US$ 25.
- Domínio myryra.com verificado no Google Search Console (TXT na HostGator, criado pelo dono) e site verificado no Play Console.
- Pendentes do dono: verificação de identidade (documento), declaração de status de comerciante, verificação de telefones (após aprovação).

## 130. Google Play: app criado, declarações e conta de revisão — 17/12/2026
- Telefones verificados pelo dono; app "MYRYRA: metas com a MIKA" (com.myryra.app, pt-BR, App, gratuito) criado pelo dono (declarações marcadas por ele).
- App content preenchido por mim: política de privacidade (myryra.com/privacidade), sem anúncios, sem ID de publicidade, não é app de governo, sem recursos financeiros, sem recursos de saúde, status de comerciante do app = sim com Termos (myryra.com/termos). Sign in details: "Sim, restrito" — credenciais a cadastrar pelo dono.
- PR #202 (perfil .aab de produção, versão 1.0.0, workflow manual, microfone MIKA) aberto, CI verde, NÃO mesclado; PR #201 fechado (incluído no #202). Imagem de destaque 1024×500 gerada e enviada.
- Conta de revisão revisor.play@myryra.com (id 4d24711b-…) criada pelo dono; com autorização ("faça") marquei email_confirmed_at em PROD (somente esta conta). Sem MFA. Plano Free (Premium não autorizado ainda).

## 131. Google Play — conteúdo do app, classificação e Data safety (2026-12-17)
- App content: política de privacidade, sem anúncios, sem Advertising ID, não governamental, sem recursos financeiros/saúde, trader = sim (termos).
- Classificação etária salva (ClassInd Livre / ESRB Everyone / PEGI 3 / IARC 3+).
- Data safety (rascunho salvo; envio final depende do Público-alvo): coleta sem compartilhamento; criptografia em trânsito; exclusão via /excluir-conta.
  Tipos: nome (opcional), e-mail e ID (obrigatórios; funcionalidade + gestão de conta), mensagens no app, eventos de agenda, conteúdo do usuário (opcionais), voz (opcional, efêmera).
- Sign in details: formulário preenchido com nome, usuário revisor.play@myryra.com e instruções; senha digitada pelo dono (não manuseada pelo agente).

## 132. Google Play — acesso do revisor, público-alvo e ficha da loja (2026-12-17)
- Sign in details salvo (conta revisora; senha digitada pelo dono).
- Público-alvo: 18+ salvo. Data safety refeito na etapa 4 (rascunho perdera as respostas) e salvo. App content: nada pendente.
- Store settings: categoria Produtividade; contato support@myryra.com e https://www.myryra.com (sem telefone público).
- Ficha padrão pt-BR (rascunho): nome, descrição curta e completa do doc; ícone 512 e destaque 1024x500 enviados.
  O destaque foi publicado no branch play-assets (store/play/feature-1024x500.png) só para o navegador buscar o arquivo.
- Pendente: 2 a 8 capturas de celular; build .aab (PR #202) e teste interno.

## 133. Google Play — capturas de tela (2026-12-17)
- 7 telas enviadas pelo dono encaixadas em 1080x1920 (sem corte), publicadas em play-assets/store/play/shots e enviadas à ficha na ordem: Você, Planeja, Ensina, Organiza, Resolve (roteiro), Resolve (pedido), Login.
- Ficha salva. Pendente na etapa Review: declaração de imagens geradas por IA (decisão do dono).

## 134. PR #202 juntada (build Android da Google Play) (2026-12-17)
- Autorizado pelo dono ("sim autorizo"). CI verde (quality, e2e, myka-regression, expo-validation). Squash e29949d em fix/mika-professora-hml-20261203. Só app móvel, workflow e teste; site não muda.
- O workflow "MYRYRA Android production AAB" só tem gatilho manual e não está no main (branch padrão), então o GitHub não o lista em Actions (dispatch pela API retorna 404).
- Disparar pelo push num branch release/android-aab foi bloqueado pelo modo automático. Aguardando a decisão do dono.

## 135. Build AAB pelo branch release/android-aab (2026-12-17)
- Dono autorizou ("faça o que tem que ser feito"). Branch release/android-aab (44554d6) adiciona o gatilho push ao workflow de produção; o checkout continua no base.
- Run 50190238307 falhou em "Require Expo token": o segredo EXPO_TOKEN não existe no repositório (o preview APK também falha desde 25/11). Nada foi enviado ao EAS.
- Próximo passo do dono: criar o token no expo.dev e cadastrar EXPO_TOKEN nos segredos de Actions do GitHub. Depois eu disparo de novo.

## 136. AAB de produção enviado ao EAS (2026-12-17)
- O dono cadastrou EXPO_TOKEN no GitHub. Run 50190238307 (tentativa 2) passou em todas as verificações (token, perfil só com valores públicos, typecheck) e pediu o build ao EAS.
- Build EAS 08e52ff2-1fa5-4143-950b-a0d8abcdc7de (conta myryras-team, perfil production, app-bundle, keystore padrão do projeto).

## 137. Roteiro 1/7 — Home simples (tela Você) — PR #203 (2026-12-17)
- Roteiro de 7 entregas salvo no projeto (claude/roadmap-entregas.md). Forma de entrega: uma por vez.
- PR #203 (feat/home-simples): saudação e Peça à MIKA no topo; um bloco de foco (sonho / próximo passo / tudo em dia); "Para hoje" aberto; o resto em "Mais da MIKA". O atalho ?anotar=1 mantém o campo de anotar no topo.
- CI verde (quality, e2e, myka-regression). Prévia: atomo-productivity-km26f1kb6-fosmais.vercel.app. NÃO publicado.
- O app Android (.aab) é nativo (Expo) e não muda com essa PR. As capturas da loja vieram do app web, e o app nativo não tem todas essas telas.

## 138. Roteiro 2/7 (parte 1) — Time Machine — PR #204 (2026-12-17)
- O dono aprovou incorporar ao roteiro a Time Machine (entrega 2), Life Cost e Life Balance (6), o Simulador de Futuros (7) e o Together (depois). Documento do roteiro atualizado no projeto.
- PR #204 (feat/time-machine): card "O custo de não começar" na prévia do plano, com horas em 1 ano começando hoje e começando em 6 meses, mais as horas até a data-alvo. Botão "Começar hoje". Cálculo puro, sem IA.
- CI verde. Prévia: atomo-productivity-pg2m5p252-fosmais.vercel.app. NÃO publicado.

## 139. Publicação #203 + #204 (2026-12-17)
- Autorizado: "seguir com publicação 203 e 204". #203 juntada (9ee0ea4). #204 rebaseada (conflito só de en.ts, união sem chaves duplicadas), CI verde, juntada (e6a557e).
- Produção: dpl_wByszvipVWkjSb9Ba1PvQxWSbdBz criado, READY e promovido. www.myryra.com/hoje serve o novo deploy (redireciona para /login sem sessão, como esperado). Erros de runtime: nenhum.
- Anterior para rollback: dpl_3opwb1dhdeUynjKoM1oorvpmXEQS.

## 140. Carrossel de atalhos de volta à primeira tela — PR #205 (2026-12-18)
- O dono notou que o carrossel de atalhos (Planeja, Ensina, Agenda, Tarefas, Resolve, Viagem) tinha ido para "Mais da MIKA" na #203.
- PR #205: o carrossel volta logo abaixo de "Seu próximo passo"; o teste garante a posição. CI verde. NÃO publicado.

## 141. Publicação #200 + #205 (2026-12-18)
- Autorizado: "publica 200 e 205". #200 juntada (e0278ba), #205 juntada (948e82a). Testes completos no base passaram (só a falha local conhecida de date-fns-tz).
- Produção: dpl_HAqApWhyuXEpMraidmE6WBUsG5b4 READY e promovido. A home mostra "Seu sonho, com data marcada." no título, no hero e no og. Erros de runtime: nenhum.
- Anterior para rollback: dpl_wByszvipVWkjSb9Ba1PvQxWSbdBz.

## 142. Google Play — versão 1 no teste interno; PR da versão 2 (2026-12-18)
- O dono enviou o .aab do EAS (build 08e52ff2): com.myryra.app 1.0.0, versionCode 1, assinado com a chave de upload do Expo, minSdk 24, targetSdk 36, 17,2 MB na instalação.
- Versão de teste interno criada (notas pt-BR); o dono clicou em "Save and publish". Status: disponível para testadores internos. A trilha fica inativa até cadastrar testadores.
- PR da versão 2: versionCode 2, bloqueia SYSTEM_ALERT_WINDOW, armazenamento, DUMP e serviço de mídia em primeiro plano; o expo-audio fica sem reprodução em segundo plano. NÃO juntada.

## 143. Google Play — testadores do teste interno (2026-12-18)
- Lista "Equipe MYRYRA" criada com o e-mail do dono, ligada à trilha de teste interno e salva. Trilha agora ativa (versão 1, 1.0.0).
- Link de convite: https://play.google.com/apps/internaltest/4701639892925591519

## 144. MIKA no chat — compromisso sem detalhes — PR #207 (2026-12-18)
- Bug relatado (print do Telegram): "Abrir um compromisso pra mim na minha agenda" foi anotado como tarefa com o próprio pedido; /start respondia "Como posso ajudar?".
- PR #207: pedido de agendar sem o quê/quando → pergunta com exemplos; evento sem dia/hora nunca vira tarefa; /start mostra o menu. NÃO publicado.

## 145. Publicação #207 (2026-12-18)
- Autorizado: "Autorizado". #207 juntada (a5cf398). Produção: dpl_36Jj3JF3cUy82qRujAUUQkAdX2YS READY e promovido (www.myryra.com serve esse deploy). Erros de runtime: nenhum.
- Anterior para rollback: dpl_HAqApWhyuXEpMraidmE6WBUsG5b4.

## 146. App Android instalado pelo teste interno; PR #206 ampliada (2026-12-18)
- O dono instalou a versão 1 pela Play (Play Protect ok) e entrou na conta. Prints mostraram: ícone genérico do Android, "YOUR LIFE. IN SYNC.", "SEU DIA COMECA AQUI", rodapé interno "MOBILE AURORA V2" e "v1.0.0 · local · PROD".
- PR #206 (rebaseada): ícone da MIKA (icon + adaptive), frase nova nas telas do app, cedilha, rodapé só com a versão na build da loja, permissões extras bloqueadas, versionCode 2. CI verde (inclui expo-validation). NÃO juntada.

## 147. PR #206 juntada e build da versão 2 no EAS (2026-12-18)
- Autorizado ("sim"). #206 juntada (cd938fe). Run 50190238307 refeito (tentativa 3, faz checkout do base) com sucesso; build EAS 3ba467bc-25cc-4487-8799-9573fee2472a (production, app-bundle, versionCode 2).

## 148. Atalhos e layout no computador — PR #208 (2026-12-18)
- Relatado pelo dono: os atalhos Passagem, Decidir e Viagem abriam só o topo do Resolve; layout do Resolve e do Convidar errado no computador.
- PR #208: os atalhos abrem a ferramenta (o hash abre "Mais ferramentas", rola até ela e foca o campo; Viagem já vem com o pedido preenchido). Resolve, Convidar e Meus gostos usam a largura da página. CI verde. Prévia: atomo-productivity-4ljdy8onz-fosmais.vercel.app. NÃO publicado.

## 149. Publicação #208 (2026-12-18)
- Autorizado: "subir o 208". #208 juntada (27908f7). Produção: dpl_HphXwVhX9qARbJ3hg2jjtdnemhwP READY e promovido. Erros de runtime: nenhum.
- Anterior para rollback: dpl_36Jj3JF3cUy82qRujAUUQkAdX2YS.

## 150. Resolve único — PR #209 (2026-12-18)
- O dono aprovou unir Resolve, Viagem, Decidir e Passagem em um só atalho.
- PR #209: a tela Você fica só com "⚡ Resolve"; no Resolve, uma fileira de botões (Viagem, Decidir, Passagem, Onde comer, Hotel, Ir a um lugar) abre cada ferramenta na mesma tela; saem os blocos dobrados; os links antigos por hash continuam funcionando. CI verde. Prévia: atomo-productivity-h9hl9k3kc-fosmais.vercel.app. NÃO publicado.

## 151. Publicação #209 (2026-12-18)
- Autorizado: "subir pr 209". #209 juntada (198b38b). Produção: dpl_EEU9Y48w26CUXzQ6bzHkb3NtiZWD READY e promovido. Erros de runtime: nenhum.
- Anterior para rollback: dpl_HphXwVhX9qARbJ3hg2jjtdnemhwP.

## 152. Sugestão de instalar o app em toda visita — PR #210 (2026-12-18)
- Pedido do dono: o aviso "Instalar MYRYRA" do Chrome aparece uma vez; ele quer a sugestão sempre, enquanto o app não estiver instalado.
- PR #210: faixa no topo no celular; o botão Instalar usa o pedido guardado do Chrome (beforeinstallprompt), com instruções de fallback para Android e iPhone. Fica escondida no modo app, no app Android e quando o Chrome informa que já está instalado (related_applications webapp). "Agora não" esconde só na sessão. CI verde. Prévia: atomo-productivity-k3c2cj2zb-fosmais.vercel.app. NÃO publicado.

## 153. Publicação #210 (2026-12-18)
- Autorizado: "Subir". #210 juntada (416e455). Produção: dpl_DwXeWzBM4DaDRrukUxQfAo1b9dEt READY e promovido. Erros de runtime: nenhum.
- Anterior para rollback: dpl_EEU9Y48w26CUXzQ6bzHkb3NtiZWD.

## 154. Vídeo de divulgação, iPhone e PR #211 (2026-12-18)
- Reels 1080x1920 de 57 s (legendas, sem voz: não há TTS e a instalação de pacotes está bloqueada) e post 1080x1350 entregues no chat, com roteiro cronometrado e legenda.
- Explicado o caminho para iPhone: PWA hoje; App Store/TestFlight exigem conta Apple Developer; lojas alternativas no Brasil precisam de autorização da Apple.
- PR #211: "Mais da MIKA" com um só cartão do Telegram (sai o TelegramCta duplicado); botão de avisos com texto curto. CI verde. NÃO publicado.

## 155. Publicação #211 (2026-12-18)
- Autorizado: "Publicar". #211 juntada (38b542e). Produção: dpl_6Z7mwEDhbSwpw5cWYiji3B1WVVbo READY e promovido. Erros de runtime: nenhum.
- Anterior para rollback: dpl_DwXeWzBM4DaDRrukUxQfAo1b9dEt.

## 156. Seletor de idioma no login — PR #212 (2026-12-18)
- Print do dono: na tela de verificação em 2 etapas, o seletor Português/English (absolute) cobria o botão "Como funciona".
- PR #212: o seletor passa para a linha do cabeçalho; "Como funciona" aparece só a partir de sm. Teste novo. CI verde. NÃO publicado.

## 157. Publicação #212 (2026-12-18)
- Autorizado: "Publicar". #212 juntada (2497dc1). Produção: dpl_AwgxTGnozy5Errv2M3Hnqv3Kvz8W READY e promovido. Erros de runtime: nenhum.
- Anterior para rollback: dpl_6Z7mwEDhbSwpw5cWYiji3B1WVVbo.

## 158. Cartão de avisos — PR #213 (2026-12-18)
- Prints do dono ("Mais da MIKA" em outra conta): o cartão de avisos tinha um espaço vazio no topo e nenhum título.
- PR #213: título "Avisos da MIKA" com uma linha de explicação; sem a margem extra do PushToggle compacto. CI verde. NÃO publicado.

## 159. Publicação #213 (2026-12-18)
- Autorizado: "Subir". #213 juntada (a73f5e8). Produção: dpl_4M1k2fh1it1MqXXN5RTXnU3FKonc READY e promovido. Erros de runtime: nenhum.
- Anterior para rollback: dpl_AwgxTGnozy5Errv2M3Hnqv3Kvz8W.

## 160. Hora da chuva — PR #214 (2026-12-18)
- Print do dono às 18h49 mostrava "Chuva provável por volta das 12h": weatherAdvice olhava 7h–22h inteiro, inclusive horas passadas.
- PR #214: considera só da hora atual (SP) até 22h; avisa "agora" quando a chuva é na hora atual; a partir das 20h usa a previsão de amanhã. Testes novos. CI verde. NÃO publicado.

## 161. Publicação #214 (2026-12-18)
- Autorizado: "Publicar". #214 juntada (144ef24). Produção: dpl_DUkNp1qMjPV4QPwhg1BT3uiQ3ubH READY e promovido. Erros de runtime: nenhum.
- Anterior para rollback: dpl_4M1k2fh1it1MqXXN5RTXnU3FKonc.

## 162. Continuidade do check-in — PR #215 (2026-12-18)
- Relato do dono: o link do "A MIKA quer saber" abria a MIKA genérica.
- PR #215: link /hoje?checkin=<jornada>#conversar abre a MIKA com a pergunta e respostas rápidas; no Telegram a mensagem convida a responder ali, e a resposta (reply_to_message) chega à MIKA com a pergunta como contexto. CI verde. NÃO publicado.
- Observação: o print do app estava em outra conta (Samantha) enquanto o Telegram é do dono; o link abre a conta que está logada no navegador.

## 163. Publicação #215 (2026-12-18)
- Autorizado: "Publicar". #215 juntada (4619b7a). Produção: dpl_7VkDzcexGXDp83CbE3A3nLiQ2yTK READY e promovido. Erros de runtime: nenhum.
- Anterior para rollback: dpl_DUkNp1qMjPV4QPwhg1BT3uiQ3ubH.

## 164. Roteiro 2/7 (parte 2) — Primeiro sonho no cadastro — PR (2026-12-20)
- Pedido do dono: "seguir com o desenvolvimento do roteiro". Entrega 1 já estava publicada; segui com a parte que faltava da entrega 2.
- Cadastro (/login, aba Criar conta): bloco "Qual é o seu sonho? (opcional)" com os 8 sonhos do catálogo e "Outro" (texto livre, 3 a 120 caracteres). Quem vem de /sonhos/<slug> já chega com o sonho marcado.
- O sonho vai em user_metadata.first_dream (signUp options.data) e no localStorage (myryra_first_dream). Google: sonho do catálogo segue no ?next permitido (/journey?dream=<slug>); texto livre fica no navegador.
- /auth/confirm: conta nova (signup/email) e sem jornada é levada direto para o planejador com o sonho; a MIKA começa o plano sozinha (fluxo ?dream= / ?goal= já existente). Com jornada, segue para Você.
- Você: sem jornada e com sonho guardado, o cartão "Seu primeiro minuto" mostra "Seu sonho: …" com "Montar meu plano agora" e "Escolher outro sonho" (volta aos chips).
- Sem migração de banco. Textos em inglês adicionados. Teste tests/first-dream-signup.test.cjs; npm test, tsc e eslint (0 erros) ok. Conferido no celular (390 px): corrigido o bloco que alargava a coluna (fieldset/grid com min-w-0).
- Fora do escopo: app nativo Android (Expo) tem cadastro próprio e ainda não pergunta o sonho.
- NÃO publicado (aguarda "publicar").

## 165. Publicação #216 (2026-12-20)
- Autorizado: "Publicar". #216 juntada (46c51bb). Produção: dpl_Bptx2yrZQYwpVsNephUNauGTDFsa READY e promovido; www.myryra.com/login?mode=signup mostra "Qual é o seu sonho?". Erros de runtime: nenhum.
- Anterior para rollback: dpl_7VkDzcexGXDp83CbE3A3nLiQ2yTK.

## 166. Roteiro 3/7 — Primeira missão guiada — PR (2026-12-20)
- Pedido do dono: "Seguir" (próxima entrega do roteiro).
- Novo guia "Sua 1ª missão · com a MIKA" no mapa da jornada (src/app/journey/first-mission-guide.tsx), só enquanto a jornada ativa não tem nenhuma missão concluída: 1) Entenda o passo (botão "Não sei por onde começar" abre a MIKA com o pedido pronto); 2) Faça por 10 minutos (cronômetro guardado no aparelho; em missão-aula abre o treinamento); 3) Conclua e ganhe +10 MYRAs (usa o mesmo fluxo de conclusão do mapa, com a conferência de MYRAs e a regra das aulas).
- "Começar minha 1ª missão" (depois de criar a jornada) leva ao guia (#first-mission; a aba Minhas jornadas abre sozinha).
- Primeira vitória: a comemoração ganha o convite "Ativar avisos" (/hoje#avisos).
- Sem migração e sem chamada nova ao servidor. Textos em inglês. Teste tests/first-mission-guide.test.cjs; npm test, tsc, eslint (0 erros). Visual conferido no celular (390 px).
- NÃO publicado (aguarda "publicar").

## 167. Publicação #217 (2026-12-20)
- Autorizado: "Publicar". #217 juntada (52c6d42). Produção: dpl_5bBN9Eygjg25rsPQrvFNkFt6cdtZ READY e promovido; www.myryra.com aponta para ele. Erros de runtime: nenhum.
- Anterior para rollback: dpl_Bptx2yrZQYwpVsNephUNauGTDFsa.
- Próxima entrega do roteiro: 4/7 — continuidade diária da jornada.

## 168. Roteiro 4/7 — Continuidade diária da jornada — PR (2026-12-20)
- Pedido do dono: "Seguir". Antes, npm audit (só dependências de produção) no branch publicado: 1 moderada (semver, ReDoS); as 13 do aviso do GitHub são do branch main parado. Correção da semver fica para PR separado.
- /api/mika/momentum passa a devolver days (últimos 7 dias em horário de SP, hoje por último, só missões com status completed) e doneToday. Função pura lastDays em src/lib/engagement/momentum.ts.
- Você: com o passo de hoje dado, o cartão vira "Passo de hoje dado ✅ · Amanhã: <próximo passo>" com a faixa dos 7 dias e "Quero adiantar"; sem passo hoje, o cartão "Seu próximo passo" mostra a faixa (quando há algum dia marcado). A tela faz um só pedido ao momentum (MomentumCard recebe os dados).
- Mapa: a comemoração de missão mostra "Passo de hoje dado · Amanhã: <próximo passo>".
- Sem migração. Textos em inglês. Teste tests/daily-continuity.test.cjs; npm test, tsc, eslint (0 erros). Visual conferido no celular (390 px).
- NÃO publicado (aguarda "publicar").

## 169. Publicação #218 (2026-12-20)
- Autorizado: "Publicar". #218 juntada (aa5d75f). Produção: dpl_4fX9wSBceJQjPNFmv29aP1Ls8zTg READY e promovido; www.myryra.com aponta para ele. Erros de runtime: nenhum.
- Anterior para rollback: dpl_5bBN9Eygjg25rsPQrvFNkFt6cdtZ.

## 170. "Mais da MIKA" sem repetir o carrossel — PR (2026-12-20)
- Print do dono: o Cofrinho estava no carrossel de atalhos e dentro de "Mais da MIKA" ("agenda, cofrinho, avisos"); pediu um lugar só, e "Agenda também".
- Cofrinho: sai de "Mais da MIKA"; abre só pelo atalho (#cofrinho), logo abaixo do carrossel, com "Fechar cofrinho". Links antigos /hoje#cofrinho (sonhos, MIKA) continuam funcionando.
- Agenda: sai a prateleira "Próximos compromissos" de "Mais da MIKA" (o atalho Agenda leva à agenda completa). Fica "Prepare-se para amanhã" (checklist do dia seguinte).
- Resumo do bloco: "Mais da MIKA · amanhã, sua semana, avisos".
- Testes atualizados (home-simple, amazon-format). npm test, tsc, eslint (0 erros). Sem migração.

## 171. Publicação #219 (2026-12-20)
- Autorizado: "Publicar". #219 juntada (d1cf169). Produção: dpl_EgRVqTVCWzFLEXuArcMemJt7P4pC READY e promovido; www.myryra.com aponta para ele. Erros de runtime: nenhum.
- Anterior para rollback: dpl_4fX9wSBceJQjPNFmv29aP1Ls8zTg.
- Próximas: roteiro 5/7 (estabilidade e experiência no celular); PR separado para a semver (moderada).

## 172. Segurança: semver 7.8.6 — PR (2026-12-20)
- npm audit (dependências de produção) no branch publicado: 1 moderada, GHSA-rfgr-cjwv-66j6 (ReDoS em node-semver >=7.0.0 <7.8.6), via next → sharp → semver 7.8.5.
- Correção: só a entrada node_modules/sharp/node_modules/semver do package-lock vai para 7.8.6 (integridade conferida no registro). `npm audit fix` desta máquina reescrevia o lock inteiro (campos libc), por isso a edição pontual. npm ci ok; npm audit --omit=dev: 0 vulnerabilidades; npm test ok.
- As 13 do aviso do GitHub (1 crítica) são do branch main, parado desde 30/11 e fora da publicação.
## 173. Roteiro 5/7 — Estabilidade e experiência no celular — PR (2026-12-20)
- Levantamento: erros de runtime em 7 dias = 1 caso (login Google com pkce_code_verifier_not_found em 15/12, começo e fim do login em navegadores diferentes; a tela de login já orienta). Varredura das páginas públicas (/, /login, cadastro, /sonhos, /sonhos/casa-propria, /termos, /privacidade, /reembolso, /excluir-conta, /privacy) em 360 e 390 px: nada vaza na horizontal. /planos não fechou "networkidle" no ambiente local (scripts de pagamento), sem achado.
- Achados do print do dono (Você, 20/12):
  1. "Seus primeiros passos" pedia a 1ª missão a quem já está na Semana 4 (o sinal vinha só das missões desta semana). Agora usa o momentum (qualquer missão concluída: idle != null) e grava o sinal no aparelho.
  2. Títulos com "Semana N:" ocupavam espaço no celular. Novo stepTitle (src/lib/journey/step-title.ts) usado no próximo passo, no "Amanhã", na prateleira "Para hoje" e no bom-dia falado; o guia da 1ª missão passa a usar o mesmo.
  3. O botão flutuante ✦ MIKA (6,5rem do fundo) cobria o fim das páginas, que reservavam 7rem. As 9 páginas com a barra do universo passam a reservar 11rem.
- Teste tests/mobile-stability.test.cjs; npm test, tsc, eslint (0 erros). Sem migração. App nativo Android (Expo) fora deste PR.
- NÃO publicado (aguarda "publicar").

## 174. Publicação #220 + #221 (2026-12-20)
- Autorizado: "Publicar". #220 (semver 7.8.6, bc01296) e #221 (roteiro 5/7, 543431a; log rebaseado por conflito só no EXECUTION_LOG) juntadas. Produção: dpl_9EsBgeP41HUey1cTnhYgQ9x5jTz2 READY e promovido; www.myryra.com aponta para ele. Erros de runtime: nenhum.
- Anterior para rollback: dpl_EgRVqTVCWzFLEXuArcMemJt7P4pC.
- Próxima: roteiro 6/7 (indicadores de progresso, Life Cost e Life Balance).

## 175. Roteiro 6/7 — Indicadores, Life Cost e Life Balance (Painel da vida) — PR (2026-12-20)
- Pedido do dono: "Seguir". Já existiam: % por jornada no mapa e o "Plano realista" (ritmo × prazo) por jornada. Faltava a visão da vida inteira.
- Nova aba "Painel da vida" no Planeja (quem já tem jornada) e atalho "◎ Painel da vida" no carrossel da Você.
  - Life Cost (aparece primeiro, só quando há o que fazer): sonho parado há 7+ dias ("a chegada já ficou cerca de N semanas mais longe") ou chegando depois da meta no ritmo atual ("chega em DD/MM/AAAA: N semanas depois da sua meta"), com "Dar um passo hoje".
  - Indicadores: cada sonho ativo com %, missões feitas/total e a chegada no ritmo atual (prazo quando está em dia; senão a data realista do Plano realista).
  - Life Balance: 5 áreas (Dinheiro, Saúde, Estudo e trabalho, Viagens e lazer, Pessoas e propósito), passos nos últimos 30 dias por área e sugestão de sonho para a primeira área sem sonho.
- Lógica pura em src/lib/life/life-panel.ts (classificação por palavras do título, sem IA); API só leitura GET /api/mika/life (requireUser com MFA, só jornadas ativas do dono, reaproveita analyzeJourneyPace).
- Sem migração. Textos em inglês. Teste tests/life-panel.test.cjs; npm test, tsc, eslint (0 erros). Visual conferido no celular (390 px) com dados de exemplo.
- NÃO publicado (aguarda "publicar").

## 176. Publicação #222 (2026-12-20)
- Autorizado: "Publicar". #222 juntada (8698a85). Produção: dpl_2VpW6nCYPmaiEeRQdJGX1eNoKbX4 READY e promovido; www.myryra.com aponta para ele. Erros de runtime: nenhum.
- Anterior para rollback: dpl_9EsBgeP41HUey1cTnhYgQ9x5jTz2.
- Próxima: roteiro 7/7 (monetização; Simulador de Futuros como destaque do Premium).

## 177. Roteiro 7/7 — Monetização: Simulador de Futuros como destaque do Premium — PR (2026-12-20)
- Pedido do dono: "Seguir" (última entrega do roteiro).
- Simulador de Futuros (src/lib/life/futures.ts, aritmética pura sobre missões restantes, ritmo observado e prazo; sem IA) dentro do Painel da vida: escolha do sonho, 4 futuros prontos (ritmo de hoje, +1 passo/semana, modo foco 2x, pausa de 1 mês) com data de chegada e semanas antes/depois da meta, e o controle "Teste o seu ritmo" (1 a 7 passos/semana) que muda a data na hora.
- Premium: novo recurso futures_simulator só no plano Premium (plans.ts). GET /api/mika/life decide no servidor: sem limites de plano ligados (BILLING_ENTITLEMENTS_ENABLED != true) todos têm o simulador completo, como os demais recursos; com limites ligados, só Premium (ou dono) tem "full"; erro de cobrança → "preview" (falha fechada). A API também passa remaining e observedPerWeek por jornada.
- Prévia para Free/Pro: o futuro de hoje fica aberto; os outros três com cadeado e desfoque, controle desligado e botão "💎 Desbloquear no Premium" (/planos#premium).
- /planos: "Simulador de Futuros" vira o primeiro destaque do Premium; comparação ganha "Painel da vida" (todos) e "Simulador de Futuros" (só Premium); cartões ganham âncora (#free, #pro, #premium).
- Sem migração. Textos em inglês. Teste tests/futures-simulator.test.cjs; npm test, tsc, eslint (0 erros). Visual conferido no celular (390 px) nos modos completo e prévia.
- NÃO publicado (aguarda "publicar").

## 178. Publicação #223 — roteiro de 7 entregas concluído (2026-12-20)
- Autorizado: "Publicar". #223 juntada (1ea2dba). Produção: dpl_AAenv57jbBy27oTjUJcqJET1RCDE READY e promovido; www.myryra.com aponta para ele. Erros de runtime: nenhum. Conferido em www.myryra.com/planos#premium: âncora abre o cartão Premium com "Simulador de Futuros" em destaque; a comparação mostra "Painel da vida" (todos) e "Simulador de Futuros" (só Premium).
- Anterior para rollback: dpl_2VpW6nCYPmaiEeRQdJGX1eNoKbX4.
- Roteiro de 7 entregas (claude/roadmap-entregas.md): 1 a 7 publicadas em 20/12 (#216, #217, #218, #221, #222, #223; 1/7 e a Time Machine já estavam). Pendência a confirmar com o dono: valor de BILLING_ENTITLEMENTS_ENABLED em produção (em preview = true; o valor de produção não pôde ser lido). Depois do roteiro: "Together" (sonhos compartilhados).

## 179. #178 (teste grátis de 7 dias) — atualização e revisão para produção (2026-12-21)
- Pedido do dono: "Favor seguir" (resolver conflito, mudança no banco e teste no sandbox).
- PR refeito sobre o branch publicado (92 commits atrás). Conflitos resolvidos em src/app/api/push/dispatch/route.ts (mantidos os avisos novos de agenda/lembretes; 'trial' entra no tipo e o aviso de 2 dias antes da cobrança fica antes do envio) e src/app/planos/pricing-cards.tsx (mantidos textos traduzidos e o pagamento internacional/Paddle; botão "Testar 7 dias grátis" e termos do teste agora traduzidos).
- Erro encontrado na migração original: redefinia myryra_push_log_kind_check com a lista antiga e apagaria os tipos 'agenda', 'event_reminder', 'event_soon' e 'tasks_idle' já usados em produção (a produção já aceita 'trial'). Trecho removido; teste garante que a migração não toca nessa regra. Arquivo renomeado para 20261221070000_billing_trial.sql.
- Conferido no banco de produção: myryra_billing_trials e myryra_billing_start_trial não existem; asaas_subscription_links, billing_payment_activations e o índice único billing_subscriptions(user_id) existem e batem com a função.
- npm test, tsc ok.
- Migração billing_trial aplicada em PROD (aprovada pelo dono no plano "Favor seguir"): tabela myryra_billing_trials (RLS ligado, sem acesso de anon/authenticated, 0 linhas) e função myryra_billing_start_trial (só service_role). Regra de tipos do push_log intacta. Sem efeito enquanto BILLING_TRIAL_ENABLED não estiver ligado em produção.
- Teste no sandbox: a prévia do branch (Asaas sandbox, teste ligado só nela) está protegida pelo login da Vercel e usa o banco de HML; o passo do cartão de teste na página do Asaas precisa ser feito pelo dono. Roteiro entregue ao dono. #178 NÃO juntado/publicado até o teste.
- (#178, 21/12) Dois defeitos corrigidos antes do teste no sandbox: (1) asaasApi não permitia /checkouts (o teste grátis não abriria); (2) a consulta GET /subscriptions?customer=…&limit=… (vínculo do teste) era recusada por ter parâmetros. Agora /checkouts está na lista e só essa consulta exata com parâmetros é aceita. Teste em tests/billing-trial.test.cjs.
## 180. Você: clima e saudação atualizam ao voltar ao app — PR (2026-12-21)
- Pergunta do dono (print às 6h17): "Essa mensagem da chuva ela não atualiza?".
- Diagnóstico: o servidor já calcula só o que vem pela frente (da hora atual até 22h; a partir das 20h, amanhã) com previsão de até 30 min (Open-Meteo). Mas a tela Você buscava os dados só ao abrir; com o app aberto em segundo plano (PWA/TWA), o aviso e o "Bom dia" ficavam parados.
- Correção: a Você relê saudação, clima, próximo passo e os 7 dias quando volta à tela depois de 10+ min (visibilitychange/focus) e a cada 30 min enquanto visível; limpeza correta dos ouvintes.
- Teste tests/home-refresh.test.cjs; npm test, tsc, eslint (0 erros). Sem migração.
## 181. "Ir para o pagamento" sem reação — diagnóstico e correção — PR (2026-12-21)
- Relato do dono (print 6h20, Premium mensal): "Eu clico e não vai para lugar nenhum".
- Apurado: nenhum registro novo em billing_asaas_checkout_attempts, asaas_provisioning_operations, asaas_subscription_links ou asaas_customer_links nas últimas horas e nenhum erro de runtime → o pedido foi recusado antes de chegar ao Asaas (checagens iniciais da rota), e essas recusas não deixavam rastro. CPF do print passa na validação; não é o app Android (o cookie do app esconderia o botão).
- Correção: a rota /api/billing/checkout registra toda recusa com status e motivo (android_app, checkout_disabled, plan_cycle, name, document, renewal_terms, auth, legal_acceptance, email, already_active), sem dados pessoais. A tela mostra o erro em destaque com o código, rola até ele, tem tempo-limite de 25 s, volta para /planos depois do login (antes ia para /dashboard) e oferece "Não abriu? Toque aqui para ir ao pagamento" se o navegador não sair para o Asaas; o modal passa a rolar em telas pequenas.
- Achado para o #178: asaasApi só permite customers/subscriptions/payments; /checkouts (usado pelo teste grátis) não está na lista → o teste grátis falharia. Corrigir no #178.
- Teste tests/checkout-diagnostics.test.cjs; npm test, tsc, eslint (0 erros).

## 182. Publicação #224 (2026-12-21)
- Autorizado: "Subir a correção 224". #224 juntada (bfcae80). Produção: dpl_tcfrnv5gwGiz6pWzt4v28coC1Q8X READY e promovido; www.myryra.com aponta para ele. Erros de runtime: nenhum.
- Anterior para rollback: dpl_AAenv57jbBy27oTjUJcqJET1RCDE.

## 183. Publicação #225 (2026-12-21)
- Autorizado: "Subir". #225 juntada (eca14cf). Produção: dpl_EtFe6hDsQczYLZE3FzwxsCPrWdca READY e promovido; www.myryra.com aponta para ele. Erros de runtime: nenhum.
- Anterior para rollback: dpl_tcfrnv5gwGiz6pWzt4v28coC1Q8X.
- Próximo: dono tenta o pagamento de novo; o motivo da recusa aparece na tela e nos logs ("[billing-checkout] refused").

## 184. Organização compartilhada ("Casa") — PR (2026-12-21)
- Pedido do dono: desenvolver "🤝 Organização compartilhada" (dividir responsabilidades da casa e da família, com responsáveis e acompanhamento) antes de "🌟 Sonho em movimento".
- Banco (supabase/migrations/20261221090000_household.sql): casas, pessoas, convites (link de uso único, 7 dias), tarefas (responsável, data, repetição diária/semanal) e histórico. RLS ligado em todas; leitura só para quem participa da casa; nenhuma escrita direta (só funções security definer com checagem de participação). Limites: 3 casas por pessoa, 8 pessoas por casa, 300 tarefas abertas. Tarefa que repete volta na próxima data a partir de hoje (atraso não acumula). Quem criou a casa sai por último; ao sair, as tarefas da pessoa ficam sem responsável; a última saída apaga a casa.
- Testado em Postgres local (PGlite) com 26 cenários: scripts/test-household-sql.mjs — todos passaram.
- API: /api/household (GET/POST), /api/household/[houseId]/invite, /members/[userId], /tasks, /api/household/tasks/[taskId](/done), /api/household/invite/[token] (prévia e entrada). Todas com login + MFA.
- Tela /casa (no Organiza): abas Tarefas (filtros Todas/Minhas/Sem responsável, nova/editar/apagar, marcar como feita), Pessoas (placar da semana, convite com Compartilhar e WhatsApp, remover/sair) e Histórico; /casa/convite/<token> para entrar com o nome que a casa vai ver. Atalhos "🏠 Casa" na Você e no Organiza. /casa, o convite e /planos entram na lista de volta depois do login (corrige também o #225, que voltava para a Você).
- Sem custo de IA. Textos em inglês. Testes tests/household.test.cjs; npm test, tsc, eslint (0 erros). Visual conferido no celular (390 px).
- Para publicar: aplicar a migração em PROD antes do deploy (a prévia usa o banco de HML, sem as tabelas). NÃO publicado.

## 185. Publicação #226 — Casa compartilhada (2026-12-21)
- Autorizado: "Seguir e publicar". Migração household aplicada em PROD (5 tabelas com RLS; authenticated só lê; anon nada; escrita só por funções) e conferida. #226 juntada (dadc3e8). Produção: dpl_6i4gpbj5CGxstyAfomHKbNquh9Gt READY e promovido. www.myryra.com/casa/convite/<token> abre e pede login para quem não está logado.
- Anterior para rollback: dpl_EtFe6hDsQczYLZE3FzwxsCPrWdca.

## 186. "Primeiro passo juntos" — PR (2026-12-21)
- Pedido do dono (texto completo na conversa de 21/12): a MIKA transforma um desejo adiado num passo desta semana e a pessoa convida alguém pelo WhatsApp; quem recebe participa pelo link, sem conta; celebração para os dois ao concluir. Aprovado com "Seguir e publicar".
- Banco (20261221120000_together_first_step.sql): myryra_together_steps e myryra_together_replies com RLS (dono só lê o que é dele); respostas sem conta só pelo servidor (função só para service_role); link de 32 hex que vence em 30 dias (+14 dias de celebração depois de concluído); até 30 respostas por passo e 5 por minuto; um aceite; até 5 passos abertos por pessoa. Testado em Postgres local: scripts/test-together-sql.mjs (19 cenários, todos ok).
- Privacidade: o desabafo original (wish) fica só na conta; o convite e o link mostram só o passo e, se a pessoa deixar marcado, o objetivo (frase curta positiva) e a data. Mensagens com links são recusadas.
- MIKA (/api/together/suggest): segurança antes de tudo (crise → ajuda humana), depois a cota diária, depois a IA (gpt-4.1-mini, store:false) com objetivo ≤60, passo que cabe na semana e uma frase de incentivo.
- Telas: /juntos (criar, convite pronto para WhatsApp no formato pedido pelo dono, acompanhar respostas, esconder mensagem, "Concluí o passo" com a celebração "Eu comecei. E você fez parte disso." e "Contar para <nome> pelo WhatsApp"); /junto/<token> público (aceitar, mensagem, combinar um momento com .ics/Google Agenda, celebração quando concluído). O dono recebe aviso no app e no Telegram (se ligado). Atalho "💜 Juntos" na Você.
- Teste tests/together-first-step.test.cjs; npm test, tsc, eslint (0 erros). Visual conferido no celular (390 px).
- Para publicar: aplicar a migração em PROD antes do deploy. NÃO publicado.

## 187. Publicação #227 — Primeiro passo juntos (2026-12-21)
- Autorizado pelo dono ("Seguir", "Posso"). Migração together_first_step aplicada em PROD e conferida: RLS ligado nas 2 tabelas; anon sem acesso; authenticated só lê; myryra_together_reply só service_role; create/owner para authenticated.
- #227 juntada (b38eb39). Produção: dpl_3LjkRF33ryYNGoU2SiLKYwjE48bP READY e promovido. www.myryra.com/junto/<token inexistente> mostra "Este link não está mais disponível"; sem erros de runtime.
- Anterior para rollback: dpl_6i4gpbj5CGxstyAfomHKbNquh9Gt.

## 188. App Android versão 3 — o site completo no app — PR (2026-12-21)
- Pedido do dono: "Segue com a versão" (versão 3 com o site completo, recomendada porque o app nativo só tinha login, Você, Agenda e MIKA professora; as capturas da loja vêm do site).
- apps/mobile: App.tsx vira uma WebView do site (src/lib/site-shell.ts: decideNavigation, siteStartUrl, BEFORE_LOAD_SCRIPT); 1.1.0 / versionCode 3; testes tests/site-shell.test.mts (9) + typecheck + expo install --check.
- Site: isNativeAndroidShell() (src/lib/android-app.ts); login sem Google dentro do app; push-toggle explica Telegram; tests/android-app-v3.test.cjs; tests/android-play-build.test.cjs aceita a versão do eas.json. npm test 569/0.
- Depois de juntar: rodar o workflow "MYRYRA Android production AAB" (build EAS) e o dono envia o .aab à Play Console.

## 189. Versão 3 do app juntada e build no EAS (2026-12-21)
- #228 juntada (054f077), CI verde (inclui expo-validation). Workflow "MYRYRA Android production AAB" run 50801522962 ok → build EAS bde4f031-0a06-42bf-a943-044cc1117a4f (production, app-bundle, 1.1.0, versionCode 3).
- Site em produção ainda não atualizado (prévia dpl_9Nfc75kfKPJzCoJkT6ceR1uTG31p pronta): a publicação aguarda confirmação do dono. Sem ela o app v3 funciona, só mostra o botão do Google (que não conclui no app).

## 190. Recuperação de senha e "Assinar" sem login — PR (2026-12-21)
- Relato do dono (prints 9h32–9h35): "Esqueci minha senha" mostrava "Não foi possível solicitar a recuperação"; em /planos, "Ir para o pagamento" levava para outra tela.
- Causa 1: com o captcha ligado, o pedido parava no navegador quando a verificação "I am human" (abaixo da senha) não estava marcada, e a mensagem era genérica. Nenhum /recover chegou ao Supabase nas últimas 24 h (auth logs). Correção: mensagem explicando e rolagem até a verificação; limite de envio e captcha vencido com mensagens próprias.
- Causa 2: logs de produção mostram [billing-checkout] refused {status:401, reason:'auth'} às 12:30 e 12:33 UTC: a conta não estava logada (logout às 12:29, login com senha inválida depois). A tela mandava ao login só depois do nome e CPF. Correção: /planos detecta 401/403 ao abrir e o modal pede "Entrar e continuar" (volta para /planos) antes de pedir dados; 401/403 no pagamento mostra o mesmo bloco.
- Testes: tests/password-reset-and-checkout-login.test.cjs; checkout-diagnostics ajustado. npm test 571/0; tsc ok; eslint 0 erros.

## 191. Publicação #229 + parte do site da versão 3 do app (2026-12-21)
- Autorizado: "Publicar". #229 juntada (265193f); inclui #228 (054f077). Produção: dpl_5PY4eHZHDe9RfvvB561SHtuxggFF READY e promovido.
- Conferido em www.myryra.com sem login: "Assinar Premium" mostra "Entre na sua conta para assinar" antes de pedir dados; "Esqueci minha senha" sem a verificação mostra a mensagem nova. Sem erros de runtime.
- Anterior para rollback: dpl_3LjkRF33ryYNGoU2SiLKYwjE48bP.

## 192. E-mail de recuperação não chega — causa: SMTP padrão do Supabase (2026-12-21)
- Auth logs 13:02 UTC: /recover 200 e mail.send (recovery) de noreply@mail.app.supabase.io. O pedido funciona; o e-mail sai pelo servidor de testes do Supabase, que só entrega para membros da equipe do projeto e tem limite baixo por hora. O mesmo vale para confirmação de cadastro.
- Correção (dono, no painel do Supabase): Authentication → Emails → SMTP Settings com o Resend (já usado no projeto: RESEND_API_KEY no Vercel): host smtp.resend.com, porta 465, usuário resend, senha = chave do Resend, remetente noreply@myryra.com, nome MYRYRA. Domínio myryra.com precisa estar verificado no Resend.
- Saída imediata para o dono: "Continuar com Google" no navegador com o mesmo Gmail.

## 194. Publicação #230 (2026-12-21)
- Autorizado: "sim". #230 juntada (09667fb). Produção: dpl_2C85eYZra1PQZEr1zEBuLb2hAQ4e READY e promovido. Cadastro em www.myryra.com sem o quadro de sonhos; sem erros de runtime.
- Anterior para rollback: dpl_5PY4eHZHDe9RfvvB561SHtuxggFF.

## 195. Google Play — versão 3 no teste interno (2026-12-21)
- O dono pediu para terminar a publicação ("pode assumir o controle"). Play Console no navegador do app Claude (conta já logada). Configuração do app: 11 de 12 tarefas ok; falta só a etapa Review da ficha (declaração de imagens com IA — decisão do dono pendente).
- .aab do EAS bde4f031 (1.1.0, versionCode 3, com.myryra.app, 48,9 MB) enviado pelo dono; notas pt-BR; aviso único: sem arquivo de desofuscação (opcional). "Save and publish" no teste interno às 10h55: "Available to internal testers", 16,1 MB na instalação, 12.728 celulares compatíveis.
- Próximos: dono testa no celular; declaração de IA; produção (Brasil) e envio para revisão com OK do dono.

## 196. Google Play — enviado para revisão de produção (2026-12-21)
- Autorizado: "vamos seguir". Ficha da loja: parágrafo PLANOS removido (app não vende planos), adicionados Primeiro passo juntos e Casa; declaração de IA: ícone e imagem de destaque rotulados como feitos com IA (capturas não). Produção: país Brasil; versão 3 (1.1.0) do teste interno (mesmo bundle), notas pt-BR.
- Visão geral de publicação: 11 mudanças enviadas ("Changes in review"); verificações rápidas do Google em andamento (até 14 min). Publicação gerenciada desligada: aprovado = publicado. Revisão do Google em geral até 7 dias.

## 197. MIKA no WhatsApp — situação na Meta e número (2026-12-21)
- Suporte para Empresas da Meta: portfólio Myryra.app (id 1870220897428889) restrito desde 09/12 por "automação fora das regras", análise "Em análise" (atualizada em 21/12; resposta típica < 4 dias). Conta de anúncios Myryra App (120247827590320088) restrita desde 12/12, sem pedido de análise (não bloqueia o WhatsApp). Recomendação: não mexer no portfólio durante a análise.
- Número da MIKA definido pelo dono: (11) 98451-7700 (chip dedicado). (11) 94812-6660 segue no app WhatsApp Business para atendimento humano.
- Após a liberação: criar a WABA no portfólio, cadastrar o número, token permanente (usuário do sistema), webhook do MYRYRA, envs WHATSAPP_* no Vercel e teste ponta a ponta.

## 198. Paddle — domínio reenviado para verificação (2026-12-21)
- E-mail do Paddle: não conseguiram verificar myryra.com (site fora do ar/sem HTTPS/bloqueio por login ou robôs). Conferido: myryra.com redireciona 308 para www.myryra.com, HTTPS válido, sem firewall customizado no Vercel; acesso automático lê a página inteira com links de Termos, Privacidade e Reembolso.
- Domínio reenviado no painel do Paddle (Get started → Verify your account) às 11h28: "myryra.com — In review". Dono confirmou que o login de e-mail pelo Resend foi configurado no Supabase (ainda sem envio novo nos logs para conferir).

## 199. MIKA no WhatsApp — número cadastrado no portfólio Myryra-Mika (2026-12-21)
- Meta manteve a restrição do portfólio Myryra.app (análise concluída em 21/12, "Não removemos as restrições"); WhatsApp Manager dele indisponível. Conta de anúncios Myryra App desabilitada em definitivo.
- Portfólio Myryra-Mika (1237308805917398, criado em 12/12, "No advertising issues"): dono ativou 2FA na conta pessoal e preencheu os dados (MYRYRA TECNOLOGIA LTDA, endereço, site). Termos da WhatsApp Business Platform e da Cloud API aceitos com OK do dono. Número +55 11 98451-7700 liberado (estava em uso) e verificado por SMS.
- Ficaram duas contas do WhatsApp com o número: "Myryra" (1211197468236632) e "Myryra-Mika" (1838005053991523), ambas "Pendente". Próximos: manter uma, app/usuário do sistema e token, registrar o número na Cloud API, webhook, envs WHATSAPP_* e teste. Sem muitas alterações no mesmo dia.
- Decisão do dono (21/12 15h19): manter a conta do WhatsApp "Myryra" (1211197468236632); a duplicada "Myryra-Mika" (1838005053991523) será removida na próxima sessão.
- 21/12 15h30: app de desenvolvedor "MYRYRA MIKA" (1700101045097506) criado no portfólio Myryra-Mika (caso de uso WhatsApp). Número na conta Myryra: phone number id 1486573407875855, "Não registrado" (registro liberado após aprovação do nome de exibição). Vercel produção: WHATSAPP_PHONE_NUMBER_ID e WHATSAPP_PUBLIC_NUMBER criados (recurso segue desligado até WHATSAPP_TOKEN, WHATSAPP_APP_SECRET e WHATSAPP_VERIFY_TOKEN existirem). Exclusão do número duplicado (1539265652603791, conta Myryra-Mika) parada na senha da Meta — feita pelo dono.
- 21/12 20h38: dono excluiu a conta duplicada "Myryra-Mika". Resta só a conta do WhatsApp "Myryra" (+55 11 98451-7700), nome de exibição "Pendente" às 20h40.

## 206. 🌟 Sonho em movimento — PR #231 (21/12, aguardando publicação)
- Na jornada ativa, painel "🌟 Sonho em movimento": custo estimado de cada etapa, uma pequena ação (5–60 min) e "📅 Pôr na agenda" (evento "⚡ ação" na agenda, sem duplicar).
- "✨ MIKA, sugira custos e pequenas ações": só preenche campos vazios; nada é salvo até tocar em "Salvar plano". Usa a cota diária da MIKA, store:false, idioma da pessoa.
- Cofrinho do sonho: cria ou atualiza uma meta em myryra_finance_goals com o valor das etapas que faltam (aparece também em Hoje) e mostra quanto guardar por semana até o prazo da jornada.
- Banco: migração 20261222090000_dream_movement.sql (myryra_dream_step_plans, myryra_dream_money), RLS só do dono, etapa precisa ser da própria jornada, cofrinho precisa ser próprio. PGlite: 15/15 (scripts/test-dream-movement-sql.mjs).
- Testes: npm test 579/0 (+7 novos), tsc e eslint ok, tela conferida em 390px.
- Para publicar: aplicar a migração em produção antes do deploy.


## 200. MIKA — vários compromissos na mesma mensagem (2026-12-21/22, publicação autorizada pelo dono em 22/12)
- Origem: chamado de 21/12 20h41. Três compromissos de 22/12 viraram só tarefas genéricas, sem hora nem lembrete, e a MIKA disse "Anotei"/"Criei" sem ter salvo.
- Causa: `api/support/mika` aceitava uma ação por resposta e não tinha o tipo compromisso; o texto da IA afirmava a gravação antes do toque no cartão.
- Correção: rota `agenda` com até 10 itens validados, cartão "Salvar tudo" (horário e lembrete ajustáveis), resposta coerente com o que foi gravado, data única nunca vira rotina. Telegram/WhatsApp gravam um registro por item e listam o que falhou.
- Testes: 579 passando, tipos sem erro. Build local não concluiu (rede bloqueia Google Fonts). Prévia compilou no Vercel. Conversa do chamado repetida no gpt-4.1-mini com as instruções novas (sem a base de conhecimento): 4 itens com hora e lembrete, nenhuma rotina. Pendente: toque real no cartão com conta logada.

## 201. Avisos no celular que chegam de verdade — PR (2026-12-22, NÃO publicado)
- Dado de produção (22/12): 40 contas, 0 aparelhos inscritos; 2 inscrições já feitas e 2 apagadas. Despachante sem falhas em 24 h (288 execuções).
- Causa: o botão olhava só o navegador e dizia "Avisos ativos" mesmo com a inscrição apagada no servidor; nada religava. O passo da Você sumia só com a permissão. Fora do chat, nenhum convite ao salvar compromisso.
- Correção: estado conferido no servidor; religa sozinho só para a mesma conta que ligou e nunca depois de desligar; troca de endereço tratada no sw.js; teste enviado na ativação; convite após salvar compromisso futuro (1x por semana, Telegram no app Android); textos em inglês; resultado anônimo nos logs como "[push]".
- Sem migração de banco. Pendente: teste em aparelho real (Android/Chrome e iPhone) após publicar; a prévia não tem a chave privada de envio.

## 203. Finanças: editar lançamentos e assinaturas (issue #7) — PR (2026-12-22, NÃO publicado)
- Conferido em produção: coluna deleted_at, permissão por coluna e política UPDATE só do dono já existem; a tela não tinha edição. A "lixeira inconsistente" da issue não está na versão atual: excluir é definitivo e pede confirmação.
- Correção: "Editar" em lançamentos (descrição, valor, tipo) e assinaturas (descrição, valor, periodicidade, vencimento), com recálculo do saldo. Excluir assinatura agora também pede confirmação.
- Sem migração. Lixeira com restauração fica como decisão do dono.

## 202. MIKA muda, renomeia e cancela compromissos pelo chat — PR (2026-12-22, NÃO publicado)
- Pedido do dono: seguir com "Ainda por desenvolver". O chat do app só criava compromissos.
- Rota de IA `agenda_change`: a agenda dos próximos 90 dias (até 60 itens) só é lida e enviada ao modelo quando a pessoa fala em mudar algo; códigos E1, E2... validados no servidor; na dúvida, a MIKA pergunta.
- Cartão antes → depois com confirmação; nada é gravado antes do toque e a MIKA não diz que já mudou.
- POST /api/mika/agenda-change: grava com a sessão da pessoa (RLS), recusa se o compromisso mudou em outro lugar, no passado ou em horário bloqueado; lembretes acompanham pelo servidor (o banco só aceita um lembrete por antecedência, recriar pelo navegador falharia).
- Correção junto: salvar pelo cartão "Salvar tudo" agora atualiza a agenda aberta (myryra:events-updated).
- Testes: 593 passando. Modelo real (gpt-4.1-mini), com trecho das instruções: "muda a manicure e cancela a visita" → 2 mudanças certas; "cancela a visita" com duas visitas → perguntou qual. Cartão conferido em 390 px.
- Sem migração. Só no chat do app; Telegram ainda não. Achado: o gatilho cancel_reminders_on_event_delete não existe em produção; o envio já ignora compromissos apagados.

## 204. Publicações de 22/12
- #232 (vários compromissos), #233 (avisos), #234 (MIKA altera a agenda) e #235 (editar Finanças) publicadas com autorização do dono. Produção atual: dpl_B7JFeBozFskH8rvGGiM7STvBhYBL (a9d63ed). Rollback: dpl_AzLmjpNBjZ62UHzHhmdKxcTaGByi.
- Pendente: teste do dono com conta logada e em aparelho real.

## 205. Chamado de 4/11: os 5 pontos conferidos — PR (2026-12-22, NÃO publicado)
1. Financeiro recusava valores: já resolvido (1.490,50 / 1490,50 / 1490.50 / 1490 / 10 aceitos).
2. Captura: agora mostra cada linha que ficou de fora e o motivo; data inexistente (31/02/2027) gera aviso no cartão.
3. Agenda: o banco já recusa bloqueios sobrepostos; a mensagem saía em inglês e agora explica o conflito. Disponibilidade já atualiza sozinha.
4. "Próximo passo": atalho direto para informar a duração da tarefa.
5. Nome único MIKA nas telas e nas instruções da IA; textos do piloto automático e de horários simplificados.
- Suporte: o dono indicou support@myryra.com como administrador; a conta ainda não existe. Liberar em support_admins depois de criada e com verificação em duas etapas.
- Android: o dono não tem projeto no Firebase; passo a passo enviado no chat.

## 207. #236 publicado e revisão do #231 (Sonho em movimento) (2026-12-22)
- #236 publicado com autorização do dono: dpl_DExRr1ZU9xfCmD4GdcxyV3KKtqGp (4fb357d). Rollback: dpl_B7JFeBozFskH8rvGGiM7STvBhYBL.
- #231 atualizado com a versão atual (conflito só neste registro) e revisado. Achado em produção: 5 das 16 jornadas ativas têm mais de 30 etapas (máximo 94); o painel ignorava as demais e o total do cofrinho sairia menor, sem aviso.
- Correções: todas as etapas entram no total; 5 por vez na tela, abertas primeiro; salva só o que mudou, em partes de até 30; a MIKA sugere para as etapas vazias da tela; cofrinho só atualiza com o plano salvo; tempo sugerido sempre existe no menu; horário ocupado e total acima do limite têm mensagem própria; agenda e cofrinho abertos se atualizam.
- Testes: 611 passando; PGlite 15/15; tela exercitada em 390 px com 94 etapas.
- Para publicar: aplicar 20261222090000_dream_movement.sql em produção ANTES do deploy (só cria duas tabelas).

## 210. Casa: descrição e lista de itens na tarefa — PR (2026-12-22, NÃO publicado)
- Relato de usuária (print iPhone 18h30): ao criar "Compras" não havia onde escrever o que comprar. Em PROD: 1 casa, 0 tarefas.
- Agora: descrição (500 letras) e lista de até 100 itens (um por linha ou separados por vírgula). Qualquer pessoa da casa marca, adiciona e tira itens; aparece quem marcou. Concluir com itens faltando pede confirmação. Tarefa repetida volta com a lista desmarcada.
- Cada item é uma linha no banco: duas pessoas marcam ao mesmo tempo sem se sobrescrever.
- iPhone: campos de data/hora não passam mais da borda do cartão (regra só para iOS, vale no app todo). NÃO verificado em iPhone real.
- Testes: npm test 612/0; scripts/test-household-sql.mjs todos ok com a nova migração; tela exercitada em 390 px.
- Para publicar: aplicar 20261222230000_household_task_items.sql em PROD ANTES do deploy (só acrescenta; a versão no ar continua funcionando).
- CI: alerta novo em es-toolkit (dependência indireta, usada pelos gráficos; GHSA-mc5p-3gj7-h877) resolvido atualizando só o package-lock. O app não usa a função afetada diretamente.

## 211. Publicação #237 (Casa: lista de itens) (2026-12-22)
- Autorizado: "Seguir" / "Favor publicar". Migração household_task_items aplicada em PROD (RLS ligada, anon sem acesso, escrita só por funções). Produção: dpl_DbW6ikxK63wDfejUbSV5Fgtd7F21 (d74f304). Rollback: dpl_AdNGYQLoyyc1EZczPDXM9RLqarF6.

## 212. App Android: conta do Google sem senha e planos — PR (2026-12-22, NÃO publicado)
- Relato do dono: no app não aparecem o Google nem a assinatura. É proposital (Google bloqueia login em WebView; vendas seguem a Google Play), mas a tela não explicava. Em PROD, 31 de 41 contas não têm senha.
- Login do app: quadro "Criou sua conta com o Google?" com "Receber link para criar senha"; erro de senha orienta quem usa Google (app e site).
- Defeito 1: o link de senha só abria no navegador que pediu (auth logs 21/12 13:21: bad_code_verifier). Pedido no app e aberto no Chrome falharia sempre. Agora o pedido usa um cliente sem PKCE; a sessão chega depois do "#", é lida em /auth/reset-password e some do endereço.
- Defeito 2: depois do autenticador era preciso tocar em salvar outra vez; em 21/12 a senha do dono não foi gravada. Agora salva em seguida.
- Planos no app: "Assinatura ainda não disponível no app" no lugar de "Em breve".
- Testes: npm test 615/0; tela exercitada com servidor de login simulado (app → link em outro navegador → autenticador → senha gravada; link expirado; planos no app e no site).
- NÃO verificado: entrega real do e-mail a quem não é da equipe do Supabase (seção 192/198). Conferir depois de publicar.
- Atenção #178 (teste grátis): vai conflitar em pricing-cards.tsx e en.ts.

## 215. "Tá combinado", versão 1 — PR (2026-12-22, NÃO publicado)
- Decisão do dono: o ChatGPT (dots, no Plus desde 02/12) ocupou o lugar do assistente pessoal; a MYRYRA muda para o que depende de várias pessoas. #239 (fazer junto na frente) pronto e segurado, para mudar a página inicial uma vez só.
- /combinado (login): criar (até 5 datas, mínimo, prazo, lugar, valor), convite e lembrete prontos para o WhatsApp, melhor data calculada por regra (sem IA), fechar, reabrir, cancelar, tirar resposta. /combinado/<token> (sem conta): datas, valor cabe ou não, mínimo próprio, o que leva; mudar, apagar, entrar depois de fechado, agenda (Google ou .ics).
- Diferenças do plano: responder já é o "sim" condicional (sem segunda confirmação em 48 h); valor é cabe/não cabe; link pessoal virou chave guardada no aparelho (quem troca de aparelho responde de novo). Pedido por frase para a MIKA e inglês ficam para depois.
- Privacidade: ninguém lê a tabela de respostas (nem o dono, por RLS sem política); a API do dono manda só nome, o que leva e a melhor data. Respostas apagadas 7 dias após o evento ou 30 após a última data (limpeza na rotina de avisos).
- Sem menu nem divulgação: só abre quem tem o endereço.
- Testes: npm test 621/0; SQL 31 cenários; fluxo completo em navegador 390 px com rotas reais e Postgres local (dono + 5 aparelhos).
- NÃO verificado: Supabase real, WhatsApp real, aviso ao dono. Texto de privacidade: falta revisão de advogado antes de abrir ao público (o teste com 5 grupos também coleta nomes: usar só com conhecidos avisados).
- Para publicar: aplicar 20261223000000_deals.sql ANTES do deploy (só cria tabelas e funções novas).

## 216. "Tá combinado" visível (2026-12-22)
- O dono autorizou publicar em produção e deixar visível ("Pode fazer a publicação em prod, pode deixar visível"): cartão e primeiro atalho na Você. Avisado: o texto de privacidade ainda não passou por advogado.

## 217. Publicação #240 (Tá combinado) (2026-12-22)
- Migração deals aplicada em PROD (RLS conferida). Produção: dpl_Cx4opSt5szoPnJSah8TUhNc5Vb74 (eda3d6f). Rollback: dpl_A25eVXQBQ5C4xW6yTyWXQxKttV28. Limpeza automática chamada com 200; sem erros.

## 218. Casa: um link de convite para o grupo todo (2026-12-22)
- Relato do dono: a família abriu o mesmo link no grupo e só a primeira pessoa entrou ("Este convite já foi usado"). Pedido: liberar o link.
- Agora o link vale para quem couber (até 8 pessoas), por 7 dias; pedir de novo devolve o mesmo; "Desativar este link" (quem criou a casa desativa todos, os demais só o próprio); remover alguém desativa os links. Mensagens próprias para casa cheia, link desativado e vencido.
- Links já enviados e no prazo passam a valer para o grupo assim que a migração 20261223010000_household_group_invite.sql entra (a tela no ar já entende).
- Para publicar: migração ANTES do deploy (acrescenta uma coluna e troca funções).

## 219. Publicação #241 (Casa: link do grupo) (2026-12-22)
- Migração household_group_invite aplicada em PROD. Produção: dpl_7YkMoiAYF5QDSKFQZVHbegKhHoZ5 (d8ba91b). Rollback: dpl_Cx4opSt5szoPnJSah8TUhNc5Vb74. Paraibuna passou de 3 para 4 pessoas depois da correção.

## 220. Tela Você enxuta — PR (2026-12-22, NÃO publicado)
- Uso em PROD (40 contas sem a equipe, pessoas que usaram ao menos uma vez): jornada 11, conversa 9, tarefas 9, agenda 8, professora 4, casa 3; zero em rotinas, vigia de preços, ideias, cofrinho, foco, conquistas, certificados, perfil público e companhia.
- Você: 5 atalhos (Combinado, Casa, Sonhos, Agenda, Tarefas) + "Ver mais" com os outros 13. "Só conversar com a MIKA" vai para "Mais da MIKA". Organiza › Início perde Foco e Planejar (seguem dentro de Tarefas).
- Nada foi apagado: páginas, dados e links antigos continuam. Só interface, sem mudança no banco.

## 221. Publicação #242 (Você enxuta) (2026-12-22)
- Produção: dpl_Chm6ycrnnotWptEvUDn9KPiUiM8w (cb8130a). Rollback: dpl_7YkMoiAYF5QDSKFQZVHbegKhHoZ5. Sem erros.

## 222. Plano com conteúdo de verdade — PR (2026-12-22, NÃO publicado)
- Relato de usuário (foto, 23h09): pediu a certificação EX200 da Red Hat e recebeu 4 passos vazios ("liste os recursos", "crie um cronograma"), sem material de estudo.
- Causa: a instrução obrigava 2 missões por semana (ação e revisão), não pedia conteúdo, ignorava os dias disponíveis; metas acima de 12 semanas nem usavam IA.
- Agora: missões por semana seguem os dias (até 7, no máximo 48 no plano; 1 por semana acima de 24 semanas), tema + exercício, simulado no fim, aviso honesto de prazo; "liste/monte cronograma" é recusado no servidor. gpt-4.1 com reserva gpt-4.1-mini; plano completo custa cerca de US$ 0,005 a 0,012. IA vale para qualquer prazo semanal; o mensal segue automático.
- Metas de estudo: cada missão tem Aula com a MIKA, Vídeos (busca no YouTube) e Para ler (busca no Google). Buscas montadas pelo app; a IA não escreve links.
- Defeito achado: todas as missões eram gravadas no mesmo instante e a tela ordena por created_at (20 jornadas em PROD). Migração 20261223020000_journey_mission_order.sql (só o INSERT de duas funções). Jornadas antigas não mudam.
- Replanejar não troca mais o plano da MIKA pelo modelo genérico.
- NÃO verificado: chamada real com a chave da OpenAI de PROD e tempo de resposta (qualidade avaliada pelo AI Gateway com o mesmo modelo). Os objetivos da prova não são consultados na fonte oficial; a tela pede para conferir.

## 223. Publicação #243 (plano com conteúdo) (2026-12-22)
- Migração journey_mission_order aplicada em PROD. Produção: dpl_EhKyuLUFUbu8tcmLncuokZnGF8xS (ad13978). Rollback: dpl_Chm6ycrnnotWptEvUDn9KPiUiM8w. Sem erros; falta ver um plano gerado em PROD.

## 224. Planos e menu, etapa 1 — PR (2026-12-22, NÃO publicado)
- Decisão do dono: Tá combinado é grátis (traz gente); os planos pagos ficam com mais sonhos (Pro) e mais MIKA (Premium). Preços iguais.
- /planos: Combinado e Casa no Free; selo "Mais escolhido" (não era verdade) vira "Recomendado"; saem "Insights avançados" (sem código), "MIKA no WhatsApp (em breve)", certificado, portfólio e Retrospectiva. "Atendimento prioritário" fica, a confirmar com o dono.
- Assinante Pro passa a ter as 5 rotinas inteligentes prometidas mesmo com os limites desligados.
- Ver mais: saem Cofrinho, Ideias, Meus gostos e Retrospectiva; os três primeiros continuam para quem já tem dados. Páginas e links continuam.
- MIKA do atendimento com os mesmos planos. Etapa 2 (ligar limites) só depois do teste com os grupos.

## 225. Publicação #244 (planos e menu, etapa 1) (2026-12-23)
- Produção: dpl_GJVQwqrG8pdtWyZqDfmf3Z621yU1 (64d2844). Rollback: dpl_EhKyuLUFUbu8tcmLncuokZnGF8xS. Sem erros.

## 226. Confirmação de e-mail dizia que falhou — PR (2026-12-23, NÃO publicado)
- Relato: o link do e-mail de cadastro "não autenticou a conta". Registros: o primeiro toque confirmou a conta; os seguintes deram "One-time token not found"; a pessoa entrou com senha 51 s depois.
- Causa: o e-mail padrão do Supabase volta para /auth/confirm com ?code=, e a página só lia token_hash. Todo cadastro por e-mail via o aviso de erro mesmo com a conta confirmada.
- Agora: ?code= entra direto (mesmo navegador) ou avisa "E-mail confirmado!" (outro navegador); link usado explica o que fazer; botão para receber novo link. Sem mudança no banco nem no Supabase.

## 227. Ver mais com 5 atalhos (2026-12-23, junto do PR #245)
- Decisão do dono: saem Ensina e Resolve (já na barra de baixo), No celular (já em Organiza) e Juntos (sem uso; confunde com o Combinado). Ficam Conta, Planos, Painel da vida, Rotinas e Convidar. Páginas continuam.

## 228. Publicação #245 (confirmação de e-mail e Ver mais) (2026-12-23)
- Produção: dpl_A6CPf8yVVN7jc45nk8BPxcVhJs7M (396f1b0). Rollback: dpl_GJVQwqrG8pdtWyZqDfmf3Z621yU1. Avisos conferidos no site; falta um cadastro real de ponta a ponta. Plano com conteúdo confirmado em PROD (14 missões com aviso, 22/12 23h50).

## 229. Tá combinado antes do login e nova abertura — PR (2026-12-23, NÃO publicado)
- /combinado aberto: a pessoa escreve primeiro; a conta grátis só é pedida para enviar. O rascunho fica no navegador (7 dias) e, no cadastro por e-mail, viaja com a conta (user_metadata.pending_deal, apagado antes de criar), porque o link do e-mail costuma abrir fora do Instagram.
- Depois de entrar, o combinado é criado uma vez e a pessoa só manda o link. Se não der, o formulário volta preenchido. Na Você, um cartão avisa que falta enviar.
- Página inicial abre com "O 'vamos marcar' que acontece"; "Seu sonho, com data marcada" vem logo depois.
- Testes: 639 unitários; fluxo completo em navegador com conta simulada (mesmo navegador e outro navegador, sem duplicar). Sem mudança no banco. Texto de privacidade do Combinado segue sem revisão de advogado.

## 230. Publicação #246 (Combinado antes do login) (2026-12-23)
- Produção: dpl_DXvjPqAinC2nPNsiPwL51EdxHqzW (c27ff9f). Rollback: dpl_A6CPf8yVVN7jc45nk8BPxcVhJs7M. Páginas conferidas no site; sem erros. Às 17h40: 0 combinados, 0 contas novas.

## 231. Contagens do Tá combinado no Painel do dono — PR (2026-12-23, NÃO publicado)
- /dono mostra, nos últimos 30 dias: abriram a página, escreveram, criados, convidados que abriram, respostas, datas fechadas e quem criou outro, com uma frase dizendo onde olhar e a meta (3 e 2 até 10/01).
- Guarda só dia, passo e número (sem nome, conta, IP ou aparelho). Triggers contam criados/respostas/fechados; falha na contagem nunca impede o uso.
- Migração 20261223200000_deal_counts.sql ANTES do deploy. Testes: 640 unitários, SQL local e navegador.
- Pendência achada: a Política de Privacidade publicada não cita o Tá combinado (nome, datas e condições dos convidados).

## 232. Publicação #247 (contagens do Tá combinado) (2026-12-23)
- Produção: dpl_GujHE8RCVMvVweUPrNodz2feq8tL (93d1bce). Rollback: dpl_DXvjPqAinC2nPNsiPwL51EdxHqzW. Migração aplicada antes.

## 233. Tá combinado: convite some no prazo e aviso sem nome — PR (2026-12-23, NÃO publicado)
- Achado ao escrever a proposta de privacidade: só as respostas eram apagadas; o convite (nome de quem criou, título, local, recado) ficava até a conta ser excluída. Agora o combinado inteiro é apagado no mesmo prazo, e o cancelado na limpeza seguinte (5 min).
- O aviso no celular/Telegram diz "Alguém respondeu", sem o nome, porque o aviso continua no aparelho depois que a resposta é apagada. Os nomes continuam na tela do organizador.
- myryra_deal_makers guarda só que a conta já criou um combinado, para "quem criou outro" continuar certo depois da limpeza.
- Migração 20261223210000_deal_purge_all.sql ANTES do deploy. Textos do site não mudam: aguardam o advogado.

## 234. Publicação #248 (2026-12-23) e app na Google Play (2026-12-24)
- #248 em produção: dpl_EjzzwQj2QQ6fZtzcCrkpVn4oUUVU (b0f01d7). Rollback: dpl_GujHE8RCVMvVweUPrNodz2feq8tL. Migração aplicada antes.
- App visível na Google Play em 24/12/2026 (com.myryra.app), conferido na página pública.

## 235. Página inicial: "Disponível na Google Play" — PR (2026-12-25, NÃO publicado)
- Botão na abertura da página inicial, escondido dentro do app Android. Em celular Android, o aviso "Instalar" (atalho do navegador) não aparece na página inicial, para não haver dois jeitos de instalar.

## 236. MIKA no WhatsApp: no ar (2026-12-30)
- Causa do bloqueio do registro: faltava a "conta de mensagens" (novo modelo da Meta). Criada a "Myryra" (1221942143693212) no portfólio Myryra-Mika; número (11) 98451-7700 registrado e "Conectado", qualidade alta.
- Usuário do sistema "MIKA" (admin) com acesso ao app MYRYRA MIKA, à conta de mensagens (total) e à conta do WhatsApp (mensagens). Chaves WHATSAPP_TOKEN, WHATSAPP_APP_SECRET e WHATSAPP_VERIFY_TOKEN criadas pelo dono no Vercel.
- Produção: dpl_AD6AUznx18taiE9JfvyE7D69w36g (mesmo commit 0b5bae1, só para ler as chaves). Rollback: dpl_GMHPtT5cLDujDUYZomjeyRr6vk3m. Webhook verificado e assinado; app publicado na Meta. 3 mensagens recebidas e 1 conta conectada às 13h08.
- Não entrar com esse número no app do WhatsApp: pode tirá-lo da API. Pendente: verificação da empresa na Meta.

## 237. Política de Privacidade com WhatsApp e Telegram — PR (2026-12-30, NÃO publicado)
- Texto aprovado pelo dono: dados tratados, IA (nesses canais a MIKA registra na hora), Meta e Telegram como destinatários, registros técnicos por até 90 dias.
- Para cumprir o texto: limpeza diária dos registros com mais de 90 dias e store:false nas 3 chamadas de IA do chat.
- Ordem para publicar: migração 20261230160000_chat_log_retention.sql, deploy, depois database/legal/publish_privacy_2026-12-30.sql (a partir daí todos veem o aceite).
- Pendências achadas, fora deste PR: store:false também falta em mika/companion, support/email-inbound e routines/smart; a política não cita o Tá combinado (aguarda o advogado) nem o Paddle.

## 238. Publicação #250 (Política de Privacidade 2026-12-30) (2026-12-30)
- Autorizado pelo dono ("Sim", 14h09), sem esperar o CI do GitHub, preso na fila por mais de 1 hora. Conferido fora dele: tsc, lint, audit, 644 testes, build e E2E público (31 ok, 8 pulados sem conta de teste, 1 falha).
- Falha do E2E é anterior a este PR: a primeira visita a /sonhos/<inexistente> responde 200 em vez de 404 (igual em 0b5bae1).
- Migração chat_log_retention aplicada antes. Produção: dpl_FjpyfmF6Epwm3UpfheKv1Vaymq5f (8e1893e). Rollback: dpl_AD6AUznx18taiE9JfvyE7D69w36g. Página conferida no site; sem erros de runtime.
- publish_privacy_2026-12-30.sql executado depois do deploy: novo aceite ativo. Pendente: conferir a tela de aceite com conta logada.

## 239. WhatsApp sem promessa de lembrete e IA sem armazenamento — PR (2026-12-30, NÃO publicado)
- Achado na conversa real do dono: a ajuda da MIKA no WhatsApp prometia agenda às 7h e avisos, mas api/push/dispatch só envia pelo app e pelo Telegram. Agora a ajuda, "ativar/parar lembretes" e o "Salvar vários" dizem que os lembretes vêm pelo app ou Telegram, com link para /hoje#avisos. Telegram não muda.
- store:false em mika/companion, support/email-inbound e routines/smart; teste cobre todas as chamadas responses.create.
- Sem banco e sem novo aceite. Futuro: lembretes no WhatsApp pedem modelos aprovados pela Meta e forma de pagamento.

## 240. Publicação #253 (2026-12-30)
- Autorizado pelo dono. CI verde. Produção: dpl_Ac7vqtLBWdJqhAKwi4SAuxaf4nRP (b4d7867). Rollback: dpl_FjpyfmF6Epwm3UpfheKv1Vaymq5f. Sem erros de runtime. #252 fechada (registro já incluído).

## 241. MIKA no WhatsApp: foco e limite do mês — PR (2026-12-30, NÃO publicado)
- Motivo: desde 01/10/2026 a Meta cobra as respostas (R$ 0,035 no Brasil) depois de 1.000 por mês, e cobra bem mais (US$ 0,0625, sem franquia) de quem ela considera "AI Provider" de assistente geral. A página oficial prevê interromper as respostas de contas sem forma de pagamento.
- Foco: no WhatsApp a MIKA cuida de agenda, tarefas, missões e provas; receitas, treinos, textos e perguntas gerais vão para o app. Telegram não muda.
- Limite: 950 respostas por mês + 50 reservadas para o aviso (uma vez por pessoa). E-mail aos donos aos 800 e no limite. WHATSAPP_MONTHLY_LIMIT muda o limite quando houver pagamento. Com o mês fechado, nada vai para a IA nem é salvo.
- Quem não tem conta recebe no máximo 3 respostas por dia. Contagem no Painel do dono.
- Migração 20261230190000_whatsapp_monthly_quota.sql ANTES do deploy. Teste SQL: scripts/test-whatsapp-quota-sql.mjs.

## 242. Publicação #254 (foco e limite no WhatsApp) (2026-12-30)
- Autorizado pelo dono. A migração expirou sem confirmação na 1ª tentativa e foi aplicada na 2ª, antes do deploy. Produção: dpl_CoQsnd4GT8updUDZ9VbvyWcLr5Y4 (615573f). Rollback: dpl_Ac7vqtLBWdJqhAKwi4SAuxaf4nRP.
- Testes reais do dono: tarefa e compromisso criados, receita recusada com o caminho para o app, ajuda nova. Contador em 11 de 950.

## 243. Primeiro resultado no mesmo dia — PR (2026-12-30, NÃO publicado)
- Motivo: 24 de 43 contas nunca criaram nada (o total inclui testes do dono) e nenhum aparelho tinha aviso ligado. O app Android ainda não recebe aviso; o e-mail chega em qualquer celular.
- Conta vazia vê uma pergunta por vez: o que não pode esquecer, quando e onde lembrar (e-mail já marcado), pronto. "Só conhecer o app" leva à tela normal. Quem já tem algo criado não vê mudança.
- Na hora marcada: aviso no celular, Telegram e/ou e-mail, com página de Já fiz, Em 1 hora e Amanhã, que abre pelo link assinado sem entrar na conta. Todo e-mail permite desligar esse lembrete.
- O envio usa a rotina de avisos existente; pode chegar alguns minutos depois da hora. Painel do dono mostra quantos marcaram e concluíram; meta: metade dos cadastros novos.
- Migração 20261230220000_first_steps.sql ANTES do deploy. Teste SQL: scripts/test-first-steps-sql.mjs.

## 244. Publicação #255 (primeiro resultado no mesmo dia) (2026-12-30)
- Autorizado pelo dono. A migração first_steps expirou sem confirmação na 1ª tentativa e foi aplicada na 2ª, antes do deploy. Produção: dpl_2yp7a5vyYwdhWh5ndRqteaJQoif8 (ca7bcea). Rollback: dpl_CoQsnd4GT8updUDZ9VbvyWcLr5Y4.
- Sem erros de runtime; a rotina de avisos rodou com a versão nova. Pendente: teste de um lembrete real por e-mail.

## 245. MIKA no chat do app: lembrete de verdade — PR (2026-12-30, NÃO publicado)
- Achado no teste do dono: "me lembre daqui a 5 minutos" recebeu "preparado", mas nada foi salvo. Causas: a IA só sabia o dia, não a hora; a trava contra promessa falsa não reconhecia "preparado"; o chat não conhecia o lembrete por e-mail.
- Agora: cartão com título, hora e e-mail marcado, salvo por /api/steps. "Sim" confirma o cartão. Tempo relativo é calculado no código, não pela IA. Sem cartão, a MIKA diz que nada foi salvo.
- Sem banco. WhatsApp e Telegram não mudam neste PR.

## 246. Publicação #256 (lembrete de verdade no chat) (2026-12-30)
- Autorizado pelo dono. Produção: dpl_9vGJCWdJczZBHKN5ERTCvVJ9LfbZ (9997de8). Rollback: dpl_2yp7a5vyYwdhWh5ndRqteaJQoif8. Sem banco.
- Teste real do dono: lembrete marcado para 20:17, aceito pelo serviço de e-mail às 20:20. Pendente: confirmar a chegada na caixa de entrada.

## 247. MIKA responde sobre a agenda e marca lembretes nos mensageiros — PR (2026-12-30, NÃO publicado)
- Achado no Telegram: "Quais são os meus compromissos para hoje?" recebeu o pedido de dados para criar um. Não havia caminho para consultar a agenda, fora a palavra "hoje" sozinha.
- Telegram, WhatsApp e chat do app: perguntas sobre a agenda leem compromissos, tarefas com data e aulas, sem passar pela IA. Falha de leitura nunca vira "nada marcado".
- Telegram e WhatsApp: "me lembre daqui a N minutos/horas" e "me lembre às 15h de ..." criam lembrete avulso. No Telegram o aviso chega ali; pelo WhatsApp vai por e-mail. A IA passa a saber a hora.
- Cartão de lembrete no app Android: uma frase só, sem pedir para ligar avisos que o app não recebe. Sem banco.

## 248. Publicação #257 (agenda e lembretes nos mensageiros) (2026-12-30)
- Autorizado pelo dono. Produção: dpl_EHudUC4UynZFMrEe3k1iYyjLpYJT (bea663f). Rollback: dpl_9vGJCWdJczZBHKN5ERTCvVJ9LfbZ. Sem banco.
- Teste real no Telegram: hoje, amanhã e esta semana responderam certo.

## 249. MIKA completa o compromisso com a hora — PR (2026-12-30, NÃO publicado)
- Achado no Telegram: depois de "Que horas é Dentista no dia 02/01?", a resposta "05h" foi tratada como assunto novo; "E no ano de 2027?" não abriu a agenda; "Sim" gerou conversa vazia.
- A política publicada diz que a conversa não é guardada, então nenhuma mensagem é armazenada: o compromisso sem hora vira tarefa do dia na hora, e a mensagem seguinte com só dia/hora (até 15 min) a transforma em compromisso ou corrige o compromisso recém-criado.
- Horas de 1h a 6h sem "da manhã": agenda como dito e mostra como corrigir para a tarde.
- Agenda por mês e ano. "Sim" solto e hora solta pedem o pedido inteiro. Sem banco.

## 250. Publicação #258 (completar compromisso com a hora) (2026-12-30)
- Autorizado pelo dono. Produção: dpl_9zguc8Kk2UVJ2YYoFbP2FgNzeYBW (c0bcfe6). Rollback: dpl_EHudUC4UynZFMrEe3k1iYyjLpYJT. Sem banco. Pendente: teste real no Telegram e chegada do e-mail de lembrete.

## 251. Cartão da Casa e segunda semana — PR (2026-12-30, NÃO publicado)
- Revisão do #239 (22/12), que conflita com a Você enxuta (#242) e com a página inicial do Tá combinado. Ficaram de fora: atalhos reordenados, convite "Faça junto" (repetia o cartão do combinado) e a seção nova da página inicial.
- Entrou: cartão da Casa na Você, só para quem tem casa com tarefa aberta ou sozinho nela; /dono mostra quem volta na segunda semana, total e de quem usa com alguém, agora incluindo o Tá combinado com resposta.
- Agenda, tarefas, Casa e combinados passam a contar como uso (listas "Semana de dd/mm", criadas por rotina, não contam).
- Consulta conferida em PROD só leitura: 5 de 36 voltaram (14%); entre quem usa junto, 2 de 4. Amostra pequena, inclui testes.
- Para publicar: migração 20261230230000_owner_funnel_second_week.sql (só troca a função de contagem). O painel funciona antes e depois dela. O #239 pode ser fechado.

## 252. Publicação #259 (cartão da Casa e segunda semana) (2026-12-30)
- Autorizado pelo dono. Migração owner_funnel_second_week aplicada. Produção: dpl_8VNQsTmRBL8DKWRHHdyrVjwTVFcQ (20729a7). Rollback: dpl_9zguc8Kk2UVJ2YYoFbP2FgNzeYBW. #239 fechado sem publicar.

## 253. Avisos no app Android (versão 4) — PR (2026-12-30, NÃO publicado)
- App 1.2.0 / versionCode 4: expo-notifications, canal "Avisos da MIKA", ícone próprio; a permissão só é pedida depois do toque da pessoa; tocar no aviso abre a página certa, sempre dentro do MYRYRA.
- Site: o app entra na lista de aparelhos já existente, então todos os avisos atuais passam a chegar nele. Envio direto pelo Firebase (FCM HTTP v1), sem o serviço de envio da Expo. Endereço já aceita token e fid (transição anunciada pelo Google, sem data).
- Versão 3 do app e navegadores: nada muda. Sem FIREBASE_SERVICE_ACCOUNT, o botão explica que ainda não está disponível.
- Do dono: projeto no Firebase com o app com.myryra.app, google-services.json (público, vai no repositório em apps/mobile), chave da conta de serviço só na Vercel (FIREBASE_SERVICE_ACCOUNT), envio do .aab à Play e declaração de dados.
- Ordem: política de privacidade aprovada → migração 20261230240000_app_devices.sql → site → build → teste interno → produção.
- Testado: 689 testes, 25 do app, SQL local 8/8, projeto Android gerado. NÃO testado: entrega real num celular (precisa do Firebase).

## 255. Publicação #260 (avisos no app Android) e versão 4 no teste interno (2026-12-31)
- Autorizado pelo dono. Projeto Firebase myryra-5ac4a (plano gratuito, sem Analytics) e app com.myryra.app criados. Migração app_devices aplicada. Produção: dpl_4vGKUncR3monYQ7RhiYE8TLiHD5i (c4b7d68). Rollback: dpl_8VNQsTmRBL8DKWRHHdyrVjwTVFcQ.
- AAB 1.2.0 (4) publicado pelo dono no teste interno da Play às 1h10.
- 1º teste real (1h25): o app pediu o cadastro, e o servidor respondeu 503 porque não conseguiu ler FIREBASE_SERVICE_ACCOUNT.

## 256. Leitura da chave do Firebase — PR (2026-12-31, NÃO publicado)
- Aceita defeitos comuns de colagem e registra só o motivo (ex.: wrong_file_google_services), nunca o conteúdo. Cartão do WhatsApp deixa de prometer jantar, aula e viagem.

## 257. Publicação #262 (leitura da chave do Firebase) (2026-12-31)
- Autorizado pelo dono. Produção: dpl_9YQpTDcNXZNqnmwWaEqtP8jHzPN1 (6825f81). Rollback: dpl_4vGKUncR3monYQ7RhiYE8TLiHD5i. Às 15h50 ainda não havia nova tentativa de ativar os avisos no app.

## 258. Entrada de quem vem dos vídeos — PR (2026-12-31, NÃO publicado)
- Três Reels entregues no chat (Tá combinado, Casa, Seu sonho com data marcada).
- /casa sem conta agora apresenta a Casa antes do cadastro (antes ia direto para o login) e entra na busca.
- Cadastro por e-mail vindo da Casa ou de um convite dela perdia o destino e caía em Você. Agora ele viaja com a conta (user_metadata.house_start, só /casa ou /casa/convite/<token>) e vale uma vez, também quando o e-mail abre em outro navegador.
- Página inicial: plano de aprendizado, aulas na agenda, ensino e prova, com exemplos.
- Corrigido: "a missão só conta depois de uma avaliação" vale só para missões com aula (mínimo 70). Ajustado na inicial, em /sonhos, no login e no certificado.
- Sem migração. NÃO testado: cadastro real por e-mail (o destino foi testado com o servidor simulado).

## 259. Publicação #263 (entrada dos vídeos) (2026-12-31)
- Autorizado pelo dono. Produção: dpl_9mCaLCCUxk4AgDNvzHRrQ6pbkncu (70e6757). Rollback: dpl_9YQpTDcNXZNqnmwWaEqtP8jHzPN1. /casa, inicial e cadastro conferidos no ar; sem erros. Falta: cadastro real por e-mail a partir de /casa.

## 260. Tá combinado pela conversa com a MIKA — PR (2026-12-31, NÃO publicado)
- "Churrasco com a turma, sábado ou domingo" no chat do app vira um cartão já preenchido. Criar pede toque ou "sim"; o link é a pessoa quem manda no grupo.
- Dias, horários, prazo, mínimo e valor são lidos pelo código (src/lib/mika-chat/deal.ts); a IA só completa. Funciona também sem a IA ou com o limite do dia esgotado.
- Compromisso já decidido com amigos continua na agenda. Usa a API e o banco que já existem: sem migração.
- NÃO testado: resposta real da IA (sem chave neste ambiente). Fora desta versão: Telegram e WhatsApp.

## 261. Publicação #264 (Tá combinado pela conversa) (2026-12-31)
- Autorizado pelo dono. Produção: dpl_5QtpPdiugZwQdnAWQjaRxSpqtTNV (0f33a91). Rollback: dpl_9mCaLCCUxk4AgDNvzHRrQ6pbkncu. Falta: teste com a IA real pelo dono.

## 262. Tá combinado no Telegram — PR (2026-12-31, NÃO publicado)
- "Churrasco com a turma, sábado ou domingo às 13h" no Telegram cria o combinado da conta ligada e responde com duas mensagens: o resumo e o convite pronto para encaminhar. A MIKA não escreve no grupo.
- Sem dia ou horário, devolve a frase completa para copiar (a conversa não é guardada). Pedido igual em 15 minutos não duplica. Limite de 5 abertos.
- Leitura toda pelo código, sem IA. O lugar dito na frase ("no parque") agora também entra no chat do app.
- WhatsApp fica de fora: o canal só cuida de agenda, tarefas e missões.
- Migração 20261231200000_deal_create_for.sql: função só do servidor; a que o app usa passa a chamá-la. Ordem: migração → site.
- Testado: 708 testes, SQL local completo. NÃO testado: envio real pelo Telegram.

## 208. Publicação #231 (Sonho em movimento) e avisos no celular (2026-12-22)
- #231 publicado com autorização do dono: migração dream_movement aplicada em PROD; dpl_AdNGYQLoyyc1EZczPDXM9RLqarF6 (848f310). Rollback: dpl_DExRr1ZU9xfCmD4GdcxyV3KKtqGp.
- Primeiro aparelho com avisos ativos em produção (22/12 14h01, Chrome do dono); teste disparado pelo servidor. Falta o dono confirmar que apareceu na tela.
- WhatsApp: Evolution API descartada por enquanto (canal não oficial arrisca o número; canal oficial depende da mesma aprovação). Nome de exibição: último status conferido "Pendente" (21/12 20h40).

## 209. #178 (teste grátis de 7 dias) — atualizado e revisado (2026-12-22, NÃO publicado, desligado)
- Conflitos resolvidos sobre 848f310 (preços: mantidos login antes dos dados, tempo-limite, erro visível e link reserva).
- Defeitos corrigidos na revisão:
  1. Quem estava em teste não via o botão de cancelar (só aparecia para status "active").
  2. O vínculo exigia nextDueDate = 8º dia, mas o Asaas cria a cobrança 40 dias antes e avança esse campo: agora vale a data da 1ª cobrança criada.
  3. O vínculo pelo webhook dependia de SUBSCRIPTION_CREATED/CHECKOUT_PAID; em PROD só chegaram eventos PAYMENT_*. Agora PAYMENT_CREATED/CONFIRMED/RECEIVED também vinculam, antes da ativação.
  4. Duas abas podiam virar duas assinaturas: a página anterior é cancelada no Asaas antes de abrir outra; assinatura antiga não paga é cancelada quando o teste começa.
  5. O aviso de 2 dias antes só chegava a quem tem avisos/Telegram: agora vai por e-mail para todos (Resend), com nova tentativa se falhar.
  6. Teste cancelado impedia excluir a conta; o teste só liga se as regras de plano (BILLING_ENTITLEMENTS_ENABLED) estiverem ligadas; ao voltar do Asaas a tela confirma sozinha.
- Testes: npm test 621/0 (7 novos executam o fluxo com Asaas e banco simulados), tsc e eslint sem erros; tela exercitada em 390 px (abrir teste e cancelar).
- NÃO verificado: Asaas de verdade. Falta o teste no sandbox com o dono (cartão de teste). Antes: BILLING_ENTITLEMENTS_ENABLED=true na prévia deste branch (hoje false). A documentação é ambígua sobre o campo customer em /checkouts: conferir no sandbox.
