// "Primeiro passo juntos": input rules shared by the API and the screens.
export const TOGETHER = { wishMax: 300, stepMax: 160, nameMax: 40, messageMax: 500, replyMax: 280 } as const;

const clean = (v: unknown, max: number) => (typeof v === "string" ? v.replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, " ").replace(/[ \t]+/g, " ").trim().slice(0, max) : "");
export const nameOf = (v: unknown) => { const s = clean(v, TOGETHER.nameMax).replace(/\n/g, " "); return s.length >= 1 ? s : null; };
export const wishOf = (v: unknown) => { const s = clean(v, TOGETHER.wishMax); return s.length >= 3 ? s : null; };
export const stepOf = (v: unknown) => { const s = clean(v, TOGETHER.stepMax).replace(/\n/g, " "); return s.length >= 3 ? s : null; };
export const messageOf = (v: unknown) => { const s = clean(v, TOGETHER.messageMax); return s.length >= 1 ? s : null; };
export const replyOf = (v: unknown) => { const s = clean(v, TOGETHER.replyMax); return s.length >= 1 ? s : null; };

/** Replies on a public link carry no links (spam, phishing): http(s), www. and bare domains are refused. */
export function hasLink(text: string): boolean {
  return /(https?:\/\/|www\.|\b[a-z0-9-]{2,}\.(com|net|org|br|io|app|xyz|info|me|ly|co|link|click|top|site|online|shop)\b)/i.test(text);
}

const DAY = 86_400_000;
export const todaySP = (now = new Date()) => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(now);
/** Default due date: the coming Sunday (today when it is Sunday) — "me pergunte no domingo". */
export function nextSunday(today = todaySP()): string {
  const ms = Date.parse(today + "T12:00:00Z");
  const dow = new Date(ms).getUTCDay(); // 0 = Sunday
  return new Date(ms + ((7 - dow) % 7) * DAY).toISOString().slice(0, 10);
}
export function dueOf(v: unknown, today = todaySP()): string | null {
  if (typeof v !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(v) || Number.isNaN(Date.parse(v + "T12:00:00Z"))) return null;
  const max = new Date(Date.parse(today + "T12:00:00Z") + 30 * DAY).toISOString().slice(0, 10);
  return v >= today && v <= max ? v : null;
}

const WEEKDAY = ["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"];
export const weekdayPt = (iso: string) => WEEKDAY[new Date(iso + "T12:00:00Z").getUTCDay()];

/** The WhatsApp invitation, built only from what the person chose to share (never the private wish). */
export function inviteText(p: { goal: string; step: string; dueOn: string; shareGoal: boolean; shareDate: boolean; today?: string }): string {
  const lower = (t: string) => t.charAt(0).toLowerCase() + t.slice(1);
  const goal = p.goal.replace(/[.!?]+$/, "");
  const step = lower(p.step.replace(/[.!?]+$/, ""));
  const opening = p.shareGoal ? `${goal}. Você topa acompanhar meu primeiro passo?` : "Você topa acompanhar meu primeiro passo?";
  const thisWeek = p.dueOn <= nextSunday(p.today ?? todaySP());
  const ddmm = `${p.dueOn.slice(8, 10)}/${p.dueOn.slice(5, 7)}`;
  const when = !p.shareDate ? `Meu primeiro passo: ${step}. Só preciso que você me pergunte como foi. 💜`
    : thisWeek ? `Nesta semana, vou ${step}. Só preciso que você me pergunte no ${weekdayPt(p.dueOn)} como foi. 💜`
    : `Até ${ddmm}, vou ${step}. Só preciso que você me pergunte no dia ${ddmm} como foi. 💜`;
  return `${opening}\n${when}`.slice(0, TOGETHER.messageMax);
}
export const goalOf = (v: unknown) => { const s = clean(v, 80).replace(/\n/g, " "); return s.length >= 3 ? s : null; };
export const togetherLink = (token: string) => `https://www.myryra.com/junto/${token}`;
export const whatsappUrl = (message: string, link: string) => `https://wa.me/?text=${encodeURIComponent(`${message}\n${link}`)}`;
export const CELEBRATION = "Eu comecei. E você fez parte disso.";
