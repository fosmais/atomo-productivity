import { COMPANY, type LegalDocument } from "./types";

// Refund policy (public page). Restates Terms item 7 and adds the international (Paddle) purchase rules.
export const refund20261217: LegalDocument = {
  kind: "refund",
  title: "Política de Reembolso",
  version: "2026-12-17",
  effectiveLabel: "Versão 2026-12-17 · Refund Policy",
  summary: [
    "Desistiu em até 7 dias da compra? Você recebe o valor integral de volta (Código de Defesa do Consumidor, art. 49).",
    "Compras internacionais em dólar, feitas pela Paddle: reembolso integral em até 14 dias da compra.",
    "Depois desse prazo, você pode cancelar quando quiser: não há multa e o plano continua até o fim do período já pago.",
    `Para pedir, fale com a MIKA no app ou escreva para ${COMPANY.email}.`,
  ],
  sections: [
    { id: "direito", title: "1. Direito de desistência", paragraphs: [
      "Você pode desistir de qualquer assinatura paga (Pro ou Premium, mensal ou anual) em até 7 dias corridos a partir da compra e receber o reembolso integral, sem precisar justificar, conforme o art. 49 do Código de Defesa do Consumidor.",
      "Nas compras internacionais pagas em dólar pela Paddle, esse prazo é de 14 dias corridos a partir da compra.",
    ]},
    { id: "depois", title: "2. Depois do prazo", paragraphs: [
      "Após o prazo de desistência, o cancelamento vale para o próximo ciclo: não há cobrança de multa e você mantém o acesso ao plano até o fim do período já pago. Não fazemos reembolso proporcional de períodos parcialmente usados, exceto quando a lei exigir ou em caso de cobrança indevida.",
      "Cobranças em duplicidade, valores incorretos ou falhas que impeçam o uso do plano pago são reembolsados integralmente, a qualquer tempo, após a verificação.",
    ]},
    { id: "como", title: "3. Como pedir", paragraphs: ["Você pode pedir o reembolso por qualquer um destes canais:"], bullets: [
      "No app: abra o botão “Ajuda MIKA” e escreva “quero reembolso”. A MIKA abre um chamado com o nosso time.",
      `Por e-mail: ${COMPANY.email}, informando o e-mail da sua conta.`,
      "Compras internacionais: também pelo link do recibo enviado pela Paddle ou em paddle.net.",
    ]},
    { id: "prazo", title: "4. Prazo e forma de devolução", paragraphs: [
      "O reembolso é feito pelo mesmo meio de pagamento usado na compra. Pix e boleto: devolução na conta indicada em até 7 dias úteis. Cartão: o estorno aparece na fatura em até 2 faturas, conforme o emissor do cartão.",
      "Após o reembolso integral, o plano volta para o Free. Suas jornadas e seu progresso continuam salvos.",
    ]},
    { id: "intermediadores", title: "5. Quem processa o pagamento", paragraphs: [
      "No Brasil (reais), o pagamento é processado pelo Asaas, intermediador indicado no checkout.",
      "Em compras internacionais (dólar), a Paddle.com Market Ltd é a revendedora autorizada (Merchant of Record): ela realiza a cobrança, recolhe os impostos aplicáveis, emite o recibo e processa o reembolso, segundo esta política.",
    ]},
    { id: "english", title: "6. In English", paragraphs: [
      "Changed your mind? International purchases paid in US dollars through Paddle can be fully refunded within 14 days of purchase, no questions asked. Brazilian purchases (BRL) have a 7-day full refund under the Consumer Protection Code.",
      "After that period you can cancel at any time: there is no fee and you keep your plan until the end of the period already paid. We do not issue partial refunds for partly used periods, except where required by law or for duplicate or incorrect charges, which are always refunded in full.",
      `To request a refund, talk to MIKA in the app (“Ajuda MIKA”), email ${COMPANY.email}, or use the link on your Paddle receipt / paddle.net. Paddle.com Market Ltd is the Merchant of Record for international orders and processes the refund to the original payment method.`,
    ]},
  ],
};
