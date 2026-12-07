# MYRYRA Android (Trusted Web Activity)

O app Android é o próprio site (www.myryra.com) aberto em tela cheia pelo Chrome. Toda melhoria publicada no site
aparece no app na hora, sem nova versão na loja. Só é preciso gerar nova versão do pacote quando mudar ícone, nome,
cores ou a configuração abaixo.

- `twa-manifest.json`: configuração para o Bubblewrap (`npx @bubblewrap/cli build`) ou referência para o PWABuilder.
- O app abre `/hoje?app=android`; o site marca o aparelho como "app Android" (cookie `myryra_app=android`) e
  **esconde a contratação de planos** até a cobrança pela Google Play ser integrada.
- **A chave de assinatura (`android.keystore`) nunca entra no Git.** Guarde-a com a senha em local seguro (cofre de senhas).
- Ligação site ↔ app: `https://www.myryra.com/.well-known/assetlinks.json`, alimentado pela variável
  `ANDROID_TWA_SHA256` no Vercel (impressão digital SHA-256 do certificado; valor público).

O app nativo em `apps/mobile` (Expo) usa o mesmo `com.myryra.app`. Se um dia ele for publicado, o nativo
substitui este pacote na mesma ficha da loja (mesma chave de assinatura).

Passo a passo completo: `docs/ANDROID_PLAY_LAUNCH.md`.
