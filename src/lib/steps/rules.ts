import { createHmac, timingSafeEqual } from "node:crypto";

/** Lembretes dos primeiros passos: pure rules (links, texts). */
const SITE = "https://www.myryra.com";
export const STEP_ACTIONS = ["done", "undo", "hour", "tomorrow", "email_off"] as const;
export type StepAction = (typeof STEP_ACTIONS)[number];
export const isStepAction = (v: unknown): v is StepAction => (STEP_ACTIONS as readonly unknown[]).includes(v);

/** The link in a reminder opens (and answers) this one step without signing in: the e-mail may open outside the app. */
export function stepToken(id: string, secret: string) {
  return createHmac("sha256", secret).update(`step:${id}`).digest("base64url").slice(0, 32);
}
export function validStepToken(id: string, token: unknown, secret: string) {
  if (secret.length < 32 || typeof token !== "string") return false;
  const a = Buffer.from(stepToken(id, secret)), b = Buffer.from(token);
  return a.length === b.length && timingSafeEqual(a, b);
}
export const stepPath = (id: string, secret: string) => `/passo/${id}?t=${stepToken(id, secret)}`;

const hm = (iso: string) => new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo", hour: "2-digit", minute: "2-digit" }).format(new Date(iso));

export function stepNotice(title: string, startsAt: string) {
  return { title: `⏰ ${title}`.slice(0, 80), body: `São ${hm(startsAt)}, como você pediu. Toque para dizer se já fez.` };
}

export function stepEmail(s: { id: string; title: string; startsAt: string; firstName: string }, secret: string) {
  const link = SITE + stepPath(s.id, secret);
  const off = `${SITE}/api/steps/${s.id}/email-off?t=${stepToken(s.id, secret)}`;
  return {
    subject: `Agora: ${s.title}`.replace(/[\r\n]+/g, " ").slice(0, 120),
    text: [s.firstName ? `Oi, ${s.firstName}!` : "Oi!", "", `São ${hm(s.startsAt)}. Você pediu para eu lembrar:`, "", s.title, "", `Já fez, ou quer deixar para depois? É só um toque:`, link, "", "MIKA, da MYRYRA", "", `Não quer mais lembretes por e-mail? ${off}`].join("\n"),
    headers: { "List-Unsubscribe": `<${off}>`, "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" },
  };
}
