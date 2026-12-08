import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * MIKA answers support e-mails at level 1 (pure helpers).
 * E-mail senders can be forged, so replies never reveal account data (plan, charges, Pix): they explain
 * how to do it inside the logged-in app, where the MIKA chat handles it with the real account.
 */
export type N1Intent = "pay" | "plan_status" | "cancel_renewal" | "refund" | "login" | "delete_account" | "how_to";

/** Resend webhooks are signed with Svix: v1 = base64(HMAC-SHA256(secret, `${id}.${timestamp}.${body}`)). */
export function validSvix(body: string, headers: { id: string | null; timestamp: string | null; signature: string | null }, secret: string, nowMs: number) {
  if (!headers.id || !headers.timestamp || !headers.signature || !secret.startsWith("whsec_")) return false;
  const ts = Number(headers.timestamp);
  if (!Number.isFinite(ts) || Math.abs(nowMs / 1000 - ts) > 300) return false;
  const expected = createHmac("sha256", Buffer.from(secret.slice(6), "base64")).update(`${headers.id}.${headers.timestamp}.${body}`).digest();
  return headers.signature.split(" ").some(part => {
    const [version, sig] = part.split(",");
    if (version !== "v1" || !sig) return false;
    const got = Buffer.from(sig, "base64");
    return got.length === expected.length && timingSafeEqual(got, expected);
  });
}

/** Never answer machines, bounces, lists or ourselves (avoids e-mail loops). */
export function shouldIgnore(from: string, headers: Record<string, string>) {
  const f = from.toLowerCase();
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(f)) return true;
  if (/@(?:[a-z0-9-]+\.)*myryra\.com$/.test(f)) return true;
  if (/^(?:no-?reply|mailer-daemon|postmaster|bounce|notifications?|donotreply)[@+.-]/.test(f)) return true;
  const h = Object.fromEntries(Object.entries(headers).map(([k, v]) => [k.toLowerCase(), String(v).toLowerCase()]));
  if (h["auto-submitted"] && h["auto-submitted"] !== "no") return true;
  if (h["precedence"] && /bulk|list|junk/.test(h["precedence"])) return true;
  if (h["list-id"] || h["list-unsubscribe"] || h["x-autoreply"] || h["x-autorespond"]) return true;
  return false;
}

export function detectN1(subject: string, text: string): N1Intent | null {
  const t = `${subject} ${text}`.toLowerCase().slice(0, 3000);
  if (/reembols|estorn|devolu|desist|dinheiro de volta/.test(t)) return "refund";
  if (/exclu(ir|são) (minha )?conta|apagar (minha )?conta|deletar (minha )?conta|lgpd|meus dados/.test(t)) return "delete_account";
  if (/cancel/.test(t)) return "cancel_renewal";
  if (/\bpix\b|2[ªa]? ?via|boleto|como pag|pagamento|fatura|cobran/.test(t)) return "pay";
  if (/meu plano|qual (é )?meu plano|at[eé] quando|renova|premium|pro\b/.test(t)) return "plan_status";
  if (/senha|n[aã]o consigo (entrar|acessar|logar)|login|acesso|c[oó]digo de verifica|autenticador|2 etapas|dois fatores/.test(t)) return "login";
  return null;
}

const SITE = "https://www.myryra.com";
const FOOTER = "\n\nSe isso não resolver, é só responder este e-mail que uma pessoa da nossa equipe continua com você.\n\nMIKA ✦ Suporte MYRYRA\nA MYRYRA nunca pede senha, código de verificação ou dados de cartão por e-mail.";

/** Level-1 answers that are safe for any sender (no account data). Two-factor and refund decisions stay with humans. */
export function n1Reply(intent: N1Intent, name: string | null): { text: string; human: boolean } {
  const hi = `Oi${name ? `, ${name.split(/\s+/)[0].slice(0, 30)}` : ""}! Aqui é a MIKA, do suporte da MYRYRA.`;
  const body: Record<N1Intent, [string, boolean]> = {
    pay: [`Para pagar por Pix, entre na sua conta em ${SITE}/planos e toque em "Pagar agora": o Pix aparece na hora, com o código para copiar. Também dá para me pedir no app: toque em ✦ MIKA e escreva "quero pagar com Pix".`, false],
    plan_status: [`Você vê seu plano, até quando ele vale e a próxima cobrança em ${SITE}/planos (entre com sua conta). No app, o botão ✦ MIKA também responde "qual é meu plano?".`, false],
    cancel_renewal: [`Para cancelar a renovação: entre em ${SITE}/planos e toque em "Cancelar renovação". Você continua com o plano até o fim do período já pago. Se preferir, toque em ✦ MIKA no app e escreva "cancelar renovação".`, false],
    refund: [`Pelo Código de Defesa do Consumidor, você pode desistir em até 7 dias da primeira contratação, com reembolso integral. Para pedir, entre no app, toque em ✦ MIKA e escreva "quero reembolso": ela confere seu caso na hora. Também registrei sua mensagem para a equipe acompanhar.`, true],
    login: [`Para trocar a senha, abra ${SITE}/login e toque em "Esqueci minha senha". Se o problema for o código do autenticador (verificação em 2 etapas), por segurança uma pessoa da equipe vai te ajudar por aqui: já encaminhei sua mensagem.`, true],
    delete_account: [`Você pode excluir sua conta e seus dados a qualquer momento em ${SITE}/excluir-conta (entre com sua conta). Se tiver dúvidas sobre seus dados (LGPD), responda este e-mail.`, false],
    how_to: ["", false],
  };
  const [msg, human] = body[intent];
  return { text: `${hi}\n\n${msg}${FOOTER}`, human };
}

export function ackReply(name: string | null) {
  return `Oi${name ? `, ${name.split(/\s+/)[0].slice(0, 30)}` : ""}! Aqui é a MIKA, do suporte da MYRYRA.\n\nRecebi sua mensagem e já encaminhei para uma pessoa da equipe, que responde em até 1 dia útil. Enquanto isso, muitas dúvidas se resolvem na hora no app: toque em ✦ MIKA em ${SITE}/hoje.\n\nMIKA ✦ Suporte MYRYRA\nA MYRYRA nunca pede senha, código de verificação ou dados de cartão por e-mail.`;
}

/** "Re: subject" without stacking prefixes. */
export function replySubject(subject: string) {
  const s = subject.replace(/[\r\n]/g, " ").trim().slice(0, 150) || "Sua mensagem para a MYRYRA";
  return /^re:/i.test(s) ? s : `Re: ${s}`;
}
