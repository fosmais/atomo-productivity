export type DealSteps = Record<"open" | "draft" | "created" | "again" | "guest_open" | "reply" | "closed", number>;
export function sumDealSteps(rows: { step: string; n: number }[]): DealSteps {
  const s: DealSteps = { open: 0, draft: 0, created: 0, again: 0, guest_open: 0, reply: 0, closed: 0 };
  for (const r of rows) if (Object.hasOwn(s, r.step)) s[r.step as keyof DealSteps] += r.n;
  return s;
}
/** Test with real groups, decided on 22/12/2026: 3 closed dates and 2 people who create another one. */
export const DEAL_GOAL = { closed: 3, again: 2, until: "10/01" } as const;
/** One sentence on where to look first. */
export function dealAdvice(s: DealSteps): string {
  if (s.closed >= DEAL_GOAL.closed && s.again >= DEAL_GOAL.again) return "Meta batida: as pessoas fecham datas e voltam. Hora de investir no Tá combinado.";
  if (!s.open && !s.created) return "Ninguém abriu a página ainda. Falta divulgar.";
  if (!s.created) return s.draft ? "Escrevem o combinado, mas param na hora de criar a conta." : "Abrem a página, mas não escrevem o combinado.";
  if (!s.guest_open) return "Combinados criados, mas o link ainda não foi aberto no grupo.";
  if (!s.reply) return "O grupo abre o link, mas ninguém responde.";
  if (!s.closed) return "O grupo responde, mas nenhuma data foi fechada ainda.";
  return s.again ? "Já fecham datas e começam a voltar." : "Fecham datas, mas ninguém criou o segundo ainda.";
}
export const daysAgo = (days: number) => new Date(Date.now() - days * 86_400_000).toISOString().slice(0, 10);
