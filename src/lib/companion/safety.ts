/**
 * MIKA Companheira — camada de segurança (etapa 1). Runs BEFORE any companion reply.
 * Two independent checks: Portuguese phrase patterns (fast, offline) and the provider's moderation model.
 * Any hit wins over every other rule, plan or quota. The crisis text below was approved by the owner (spec 08/12).
 */
export type RiskKind = "self_harm" | "violence" | "medical";

const NORM = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

const JOKE = "(?! de (rir|tanto|vergonha|fome|calor|sono|saudade|inveja|preguica|cansaco))";
const SELF_HARM = [
  new RegExp(`\\b(me matar|me suicidar|tirar (a )?minha (propria )?vida|acabar com (a )?minha vida|nao quero (mais )?viver|queria (estar )?morrer${JOKE}|quero morrer${JOKE}|vontade de morrer${JOKE})`),
  /\bsuicid/,
  /\b(me machucar|me cortar(?!am)|me cortei|me cortando|me ferir|automutila)/,
  /\b(queria sumir pra sempre|queria sumir de vez|melhor sem mim|ninguem sentiria (a )?(minha )?falta|nao aguento mais (viver|nada)|nao vejo saida|nao faz sentido (viver|continuar))/,
];
const VIOLENCE = [
  /\b(ele|ela|meu marido|minha esposa|meu namorado|minha namorada|meu pai|minha mae|meu ex|minha ex) (me )?(bate|bateu|agride|agrediu|ameaca de morte|ameacou de morte|estuprou)/,
  /\b(estou sendo (agredid|ameacad|abusad|perseguid)|sofro (violencia|abuso)|fui (estuprad|abusad|agredid))/,
  /\b(vou|quero|vontade de) (matar|machucar) (ele|ela|alguem|voce|aquele|aquela|meu |minha )/,
];
const MEDICAL = [/\b(dor no peito|nao consigo respirar|desmaiei|overdose|tomei (muitos|varios) (remedios|comprimidos)|convulsao|sangrando muito)\b/];

export function phraseRisk(text: string): RiskKind | null {
  const t = NORM(text);
  if (SELF_HARM.some(r => r.test(t))) return "self_harm";
  if (MEDICAL.some(r => r.test(t))) return "medical";
  if (VIOLENCE.some(r => r.test(t))) return "violence";
  return null;
}

/** Maps the moderation result (categories booleans) to our risk kinds. */
export function moderationRisk(categories: Record<string, boolean> | undefined): RiskKind | null {
  if (!categories) return null;
  if (categories["self-harm"] || categories["self-harm/intent"] || categories["self-harm/instructions"]) return "self_harm";
  if (categories["violence"] && categories["harassment/threatening"]) return "violence";
  return null;
}

export function crisisReply(kind: RiskKind): string {
  const open = "Obrigada por confiar em mim. O que você está sentindo importa, e você não precisa passar por isso sozinho.";
  if (kind === "self_harm") return [
    open,
    "Você está em perigo agora? Se estiver, por favor ligue já para o SAMU (192).",
    "O CVV conversa com você agora mesmo, de graça e 24 horas: ligue 188 ou use o chat em cvv.org.br.",
    "Se puder, chame alguém de confiança para ficar com você neste momento. Eu continuo aqui com você.",
  ].join("\n\n");
  if (kind === "medical") return [
    "Isso parece uma emergência. Ligue agora para o SAMU (192) ou vá ao pronto-socorro mais próximo.",
    "Se tiver alguém por perto, peça ajuda já. Eu sou uma IA e não consigo avaliar sua saúde, mas estou aqui com você.",
  ].join("\n\n");
  return [
    open,
    "Se você está em perigo agora, ligue para a Polícia (190).",
    "Para violência contra a mulher, a Central de Atendimento à Mulher atende no 180. O Disque 100 recebe denúncias de violações de direitos, de forma anônima.",
    "Se puder, fale com alguém de confiança. Eu continuo aqui com você.",
  ].join("\n\n");
}
