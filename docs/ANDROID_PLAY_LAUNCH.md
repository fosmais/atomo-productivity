# Lançamento do MYRYRA na Google Play — passo a passo

Decisão do dono (06/12/2026): publicar o **site empacotado como app** (Trusted Web Activity). O app nativo
(`apps/mobile`) fica para depois, se for necessário.

## O que já está pronto no site (PR "android-ready")
- **Excluir minha conta**, no app e na web: `https://www.myryra.com/excluir-conta` (exigência da Play e da LGPD).
- Manifesto do app, ícones (inclusive o adaptável do Android), atalhos e tela "sem conexão".
- Avisos com o app fechado (web push) funcionam dentro do app Android.
- Arquivo de ligação site ↔ app (`/.well-known/assetlinks.json`), que só precisa da impressão digital da chave.
- Dentro do app a contratação de planos fica escondida (regra de cobrança da Google; ver "Cobrança").

## 1. Conta de desenvolvedor (você)
**Recomendado: conta de organização (CNPJ).**
- Taxa única de US$ 25.
- Conta pessoal criada depois de 13/11/2023 só publica após um **teste fechado com 12 pessoas por 14 dias seguidos**.
  Conta de organização é isenta.
- Para organização, o Google pede o **número D-U-N-S** do CNPJ (gratuito, pela Dun & Bradstreet; leva alguns dias)
  e um site com o mesmo nome da empresa.
- Acesse play.google.com/console → criar conta → Organização.

## 2. Gerar o pacote do app (você, ~15 min)
Caminho mais simples, sem instalar nada: **PWABuilder** (ferramenta gratuita da Microsoft).
1. Abra pwabuilder.com e digite `https://www.myryra.com`.
2. Escolha **Android → Google Play**.
3. Preencha: Package ID `com.myryra.app`, nome `MYRYRA`, URL inicial `/hoje?app=android`,
   cores `#070B1A`, **Notificações: ativadas**. Assinatura: **criar nova chave**.
4. Baixe o pacote. Ele traz: o arquivo `.aab` (vai para a loja), a **chave de assinatura** e as senhas.
   **Guarde a chave e as senhas num cofre de senhas. Se perder, não consegue atualizar o app.**
   Nunca coloque a chave no Git nem no chat.

(Alternativa técnica: `npx @bubblewrap/cli build` dentro de `apps/android-twa`.)

## 3. Ficha na Play Console (você; posso escrever os textos)
- Nome: MYRYRA · Descrição curta e completa · Ícone 512×512 (`public/play-store-icon-512.png`, quadrado cheio)
  · Imagem de destaque 1024×500 · 2 a 8 capturas de tela do celular.
- Política de privacidade: `https://www.myryra.com/privacidade`
- Exclusão de conta: `https://www.myryra.com/excluir-conta`
- Segurança dos dados: preencher conforme a política de privacidade (dados de conta, agenda, conteúdo criado;
  criptografia em trânsito; o usuário pode pedir exclusão).
- Classificação de conteúdo (questionário) · Público-alvo: 18+ (recomendado para começar).
- App com login: fornecer **conta de teste** para a revisão do Google (sem 2ª etapa, ou com instruções).

## 4. Ligar site ↔ app
Depois de subir o `.aab`: Play Console → **Integridade do app → Assinatura do app** → copie a
**impressão digital SHA-256** do *certificado de assinatura do app*. Coloque no Vercel (Production):
`ANDROID_TWA_SHA256 = AA:BB:...` (se usar também a chave de upload localmente, separe por vírgula). Me avise
para publicar. Sem isso o app abre com uma barra de endereço no topo.

## 5. Testar e publicar
- Teste interno (até 100 pessoas, imediato) → teste fechado → produção.
- Conta pessoal: os 12 testadores por 14 dias contam a partir do teste fechado.
- Revisão do Google para produção: em geral alguns dias.

## Cobrança dentro do app
A Google exige o **Google Play Faturamento** (ou o programa de escolha de faturamento onde estiver disponível)
para vender assinatura digital dentro do app. Por isso, na primeira versão, o app **não mostra contratação**; a cobrança
pelo site (Asaas) segue valendo no navegador. Integrar Play Faturamento é uma etapa futura.

## Pendências de produto antes da loja
- [ ] Textos da ficha e capturas de tela.
- [ ] Conta de teste para a revisão.
- [ ] Ligar os avisos (chaves VAPID — ver log seção 45).

## Versão 3 (1.1.0, versionCode 3) — o site completo dentro do app (21/12/2026)
- O app Expo passa a abrir `https://www.myryra.com/hoje?app=android` numa WebView: tudo o que está publicado no site aparece no app, sem nova versão na loja.
- Páginas do MYRYRA abrem no app; outros sites, WhatsApp, telefone e e-mail abrem fora; javascript:, file: e intent: são recusados. Botão voltar do Android volta dentro do site. Tela "Sem conexão" com "Tentar de novo".
- O app marca o cookie `myryra_app=android` antes do site carregar (planos e pagamento escondidos/recusados) e se identifica com `MyryraApp/Android` no user agent: o login Google fica escondido (o Google bloqueia login em WebView) e o aviso de notificações explica que, no app, os avisos chegam pelo Telegram.
- Pendente para depois: notificações nativas do Android (expo-notifications) e download de arquivos .ics dentro do app.
