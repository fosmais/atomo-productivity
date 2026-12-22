// "Tá combinado": input rules and texts shared by the API and the screens.
import { hasLink } from "../together/rules";

export const DEAL = { options: 5, nameMax: 40, titleMax: 80, placeMax: 80, noteMax: 280, bringsMax: 60, people: 20 } as const;
const clean = (v: unknown, max: number) => (typeof v === "string" ? v.replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim().slice(0, max) : "");
export const text = (v: unknown, max: number, min = 1) => { const s = clean(v, max); return s.length >= min ? s : null; };
export const intIn = (v: unknown, lo: number, hi: number) => (typeof v === "number" && Number.isInteger(v) && v >= lo && v <= hi ? v : null);
export const choicesOf = (v: unknown, options: number): number[] | null =>
  Array.isArray(v) && v.length <= DEAL.options && v.every(x => intIn(x, 1, options)) ? [...new Set(v as number[])].sort() : null;
export const datesOf = (v: unknown, now = Date.now()): string[] | null => {
  if (!Array.isArray(v) || !v.length || v.length > DEAL.options) return null;
  const ms = v.map(x => (typeof x === "string" && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(x) ? Date.parse(x) : NaN));
  if (ms.some(m => Number.isNaN(m) || m <= now || m > now + 365 * 86_400_000)) return null;
  return [...new Set(ms)].sort((a, b) => a - b).map(m => new Date(m).toISOString());
};
/** "800", "1.200,50" → cents. Empty = no price. */
export function centsOf(v: string): number | null {
  const s = v.replace(/[^\d.,]/g, "");
  if (!s) return null;
  const n = Number(/,\d{1,2}$/.test(s) ? s.replace(/\./g, "").replace(",", ".") : /\.\d{1,2}$/.test(s) ? s.replace(/,/g, "") : s.replace(/[.,]/g, ""));
  return Number.isFinite(n) && n > 0 ? Math.round(n * 100) : null;
}
export const linkIn = (...parts: (string | null)[]) => parts.some(p => p && hasLink(p));

const tz = "America/Sao_Paulo";
export const whenPt = (iso: string) => {
  const p = Object.fromEntries(new Intl.DateTimeFormat("pt-BR", { timeZone: tz, weekday: "long", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(new Date(iso)).map(x => [x.type, x.value]));
  return `${p.weekday.replace("-feira", "")}, ${p.day}/${p.month} às ${p.minute === "00" ? `${Number(p.hour)}h` : `${Number(p.hour)}h${p.minute}`}`;
};
export const brl = (cents: number) => new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(cents / 100).replace(/\u00a0/g, " ");
export const ddmm = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}`;
export const dealLink = (token: string) => `https://www.myryra.com/combinado/${token}`;
export const whatsapp = (message: string) => `https://wa.me/?text=${encodeURIComponent(message)}`;

export type DealText = { title: string; place: string | null; options: string[]; minPeople: number; costCents: number | null; replyBy: string; link: string };
export function inviteText(d: DealText): string {
  return [`*${d.title}*: bora fechar?`,
    d.options.length > 1 ? `${d.options.length} datas possíveis. Marque as que você pode.` : whenPt(d.options[0]),
    [d.place, d.costCents ? `${brl(d.costCents)} por pessoa` : null, `sai com ${d.minPeople} pessoas`].filter(Boolean).join(" · "),
    `Responda até ${ddmm(d.replyBy)}, sem baixar nada:`, d.link].join("\n");
}
export const remindText = (d: DealText, answered: number) =>
  [`Falta pouco para fechar *${d.title}*!`, answered === 1 ? "1 pessoa já respondeu." : answered ? `${answered} pessoas já responderam.` : "Ninguém respondeu ainda.", "Você ainda não disse se vai? Leva 30 segundos:", d.link].join("\n");
export const closedText = (d: DealText & { at: string; names: string[] }) =>
  [`✅ *Tá combinado!* ${d.title}`, whenPt(d.at) + (d.place ? `, ${d.place}` : ""), `Vão: ${d.names.join(", ")}`, `Detalhes e agenda: ${d.link}`].join("\n");
