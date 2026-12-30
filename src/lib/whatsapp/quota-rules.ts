/** Pure rules of the monthly WhatsApp limit. Meta includes 1,000 replies a month; we stop at 950 and keep 50 for the "limit reached" notice. */
export const DEFAULT_LIMIT = 950;
export const RESERVE = 50;

/** WHATSAPP_MONTHLY_LIMIT raises (or lowers) the limit once the Meta account has a payment method. */
export function monthlyLimit(raw: string | undefined) {
  const n = Number(raw);
  return raw && Number.isInteger(n) && n >= 1 && n <= 1_000_000 ? n : DEFAULT_LIMIT;
}
export const alertAt = (limit: number) => (limit === DEFAULT_LIMIT ? 800 : Math.max(1, Math.floor(limit * 0.8)));

/** First day of the month in São Paulo (UTC-3), the key of myryra_whatsapp_usage. */
export const monthStart = (now = Date.now()) => `${new Date(now - 3 * 3_600_000).toISOString().slice(0, 7)}-01`;

export const LIMIT_NOTICE = "Chegamos ao limite de conversas da MIKA no WhatsApp neste mês. 💜 Não registrei o que você mandou agora: anote pelo app, em https://www.myryra.com/hoje. Volto a responder aqui no dia 1º.";

export function ownerAlert(sent: number, limit: number): { subject: string; text: string } | null {
  if (sent === limit) return {
    subject: `MIKA no WhatsApp: limite do mês atingido (${limit})`,
    text: `A MIKA enviou ${sent} respostas pelo WhatsApp neste mês e parou de responder por lá até o dia 1º. Cada pessoa que escrever recebe um único aviso apontando para o app.\n\nPara voltar antes: cadastre uma forma de pagamento na conta de mensagens da Meta, aumente WHATSAPP_MONTHLY_LIMIT no Vercel e publique de novo.\n\nPainel: https://www.myryra.com/dono`,
  };
  if (sent === alertAt(limit)) return {
    subject: `MIKA no WhatsApp: ${sent} de ${limit} respostas neste mês`,
    text: `A MIKA já enviou ${sent} respostas pelo WhatsApp neste mês. Em ${limit}, ela para de responder por lá até o dia 1º.\n\nA Meta inclui 1.000 respostas por mês; depois disso, cobra por mensagem.\n\nPainel: https://www.myryra.com/dono`,
  };
  return null;
}
