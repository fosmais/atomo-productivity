// Casa compartilhada: input rules shared by the API (the database enforces the same limits).
export const HOUSE_LIMITS = { houses: 3, members: 8, nameMax: 40, taskMax: 120, itemMax: 120, items: 100, detailsMax: 500 } as const;
export type Repeat = "none" | "daily" | "weekly";

const clean = (v: unknown, max: number) => (typeof v === "string" ? v.replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim().slice(0, max) : "");
export const houseName = (v: unknown) => { const s = clean(v, HOUSE_LIMITS.nameMax); return s.length >= 2 ? s : null; };
export const personName = (v: unknown) => { const s = clean(v, HOUSE_LIMITS.nameMax); return s.length >= 1 ? s : null; };
export const taskTitle = (v: unknown) => { const s = clean(v, HOUSE_LIMITS.taskMax); return s.length >= 1 ? s : null; };
/** Details keep their line breaks. */
export const detailsOf = (v: unknown) => (typeof v === "string" ? v.replace(/\r\n?/g, "\n").replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, " ").replace(/\n{3,}/g, "\n\n").trim().slice(0, HOUSE_LIMITS.detailsMax).trim() : "") || null;
export const itemsOf = (v: unknown) => (Array.isArray(v) ? v.slice(0, HOUSE_LIMITS.items).map(x => clean(x, HOUSE_LIMITS.itemMax)).filter(Boolean) : []);
/** "one per line", or a single line with commas ("arroz, leite, 1,5 kg de carne" → 3 items; the decimal comma stays). */
export function splitItems(text: string): string[] {
  const lines = text.split(/[\n;]+/).map(l => l.trim()).filter(Boolean);
  const parts = lines.length === 1 ? lines[0].split(/,(?!\d)/) : lines;
  return itemsOf(parts.map(p => p.replace(/^\s*(?:[-*•–]|\d{1,2}[.)](?=\s)|\[ ?\])\s*/, "")));
}
export const repeatOf = (v: unknown): Repeat => (v === "daily" || v === "weekly" ? v : "none");
export const dueOf = (v: unknown) => (typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v + "T12:00:00Z")) ? v : null);
export const todaySP = (now = new Date()) => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(now);
export const inviteLink = (token: string) => `https://www.myryra.com/casa/convite/${token}`;

/** Postgres error code → HTTP answer (messages in Portuguese, shown to the person). */
export function dbError(code: string | undefined): { status: number; error: string } {
  switch (code) {
    case "23514": return { status: 409, error: "Limite atingido: até 3 casas por pessoa, 8 pessoas por casa e 300 tarefas abertas." };
    case "54000": return { status: 409, error: "Esta lista chegou ao limite de 100 itens." };
    case "23505": return { status: 409, error: "Este convite já foi usado. Peça um novo link." };
    case "P0002": return { status: 404, error: "Não encontrado, ou você não participa desta casa." };
    case "42501": return { status: 403, error: "Só quem criou a casa pode remover outras pessoas." };
    case "22023": return { status: 400, error: "Confira os dados: nome, tarefa e responsável precisam ser válidos." };
    default: return { status: 503, error: "Não foi possível agora. Tente de novo em instantes." };
  }
}
