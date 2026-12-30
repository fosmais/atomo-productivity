/**
 * "Quais são meus compromissos para hoje?": a question about the person's own agenda, answered with real data.
 * Pure (no I/O). Asking to see is never asking to create.
 */
export type AgendaRange = { from: string; to: string; label: string }; // AAAA-MM-DD in São Paulo, both included

const DAY = 86_400_000;
const plain = (s: string) => s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/\s+/g, " ").trim();
const spDay = (ms: number) => new Date(ms - 3 * 3_600_000).toISOString().slice(0, 10);
const br = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}`;
const WEEK = ["domingo", "segunda", "terca", "quarta", "quinta", "sexta", "sabado"];
const WEEK_LABEL = ["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"];

const MONTHS = ["janeiro", "fevereiro", "marco", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
const DAY_WORD = `mes|ano|20\\d{2}|${MONTHS.join("|")}|hoje|amanha|semana|segunda|terca|quarta|quinta|sexta|sabado|domingo|dia \\d{1,2}|\\d{1,2}/\\d{1,2}`;
const THING = /\b(compromissos?|agenda|tarefas?|eventos?|reuniao|reunioes|consultas?|lembretes?|marcad[oa]s?|programad[oa]s?|agendad[oa]s?)\b/;
const MINE = new RegExp(`\\b(meus?|minhas?|tenho|temos|marcad[oa]s?|programad[oa]s?|agendad[oa]s?|${DAY_WORD})\\b`);
const OPENING = /^(?:(?:oi|ola|mika|e|entao|por favor|bom dia|boa tarde|boa noite)[,!. ]+)*(?:quais?|que|o que|quantos|quantas|quando|mostr\w*|me mostr\w*|me (?:diga|diz|fala|fale|passa|passe|manda|mande)|ver|vej[ao]|list\w*|(?:quero|queria|gostaria de|posso|pode|preciso) (?:ver|saber|consultar|me mostrar)|consultar|como (?:esta|ta|ficou|e)|tem|tenho|ha)\b/;
const CREATES = /\b(marcar|marque|marca|agendar|agende|cri(?:a|ar|e)|coloc\w*|adicion\w*|anot\w*|inclu\w*|cancel\w*|remarc\w*|desmarc\w*|mud(?:a|ar|e)|troc\w*|apag\w*|exclu\w*|lembr(?:e|a|ar)|avis\w*)\b/;
const ABOUT_APP = /\b(plano|planos|limite|funciona\w*|preco|custa|significa|serve|como (?:faco|uso|usar|criar))\b/;
const SHORT = new RegExp(`^(?:a |minha |meus |minhas |os |as )*(?:agenda|compromissos|tarefas)(?: (?:de|do|da|para|pra|desta|dessa|nesta|na|no|a))*(?: (?:${DAY_WORD})(?:[- ]feira)?(?: que vem)?)?[?.! ]*$`);
const FREE = new RegExp(`\\b(?:o que|oque|algo|alguma coisa|nada)\\b.*\\b(?:tenho|temos|tem)\\b.*\\b(?:${DAY_WORD})\\b|\\b(?:tenho|temos|tem)\\b.*\\b(?:algo|alguma coisa|algum|alguma)\\b.*\\b(?:${DAY_WORD})\\b|\\b(?:estou|to|tou) livre\\b.*\\b(?:${DAY_WORD})\\b`);

const PERIOD_ONLY = new RegExp(`^(?:(?:e|mas|o|a|no|na|em|de|do|da|para|pra|est[ea]|ess[ea]|n?est[ea]|n?ess[ea]|depois|fim|final|proxim[oa]|que|vem|feira|inteiro|todo)[ -]+)*(?:${DAY_WORD})(?:[ -](?:de|do|que|vem|feira|semana|inteir[oa]|tod[oa]|amanha|20\\d{2}))*[?.! ]*$`);
/** "E amanhã?", "E no ano de 2027?": only a period, the follow-up of an agenda question. */
export const onlyPeriod = (text: string) => PERIOD_ONLY.test(plain(text));

/** True only for questions about what is already there. */
export function asksAgenda(text: string): boolean {
  const t = plain(text);
  if (t.length > 120 || CREATES.test(t) || ABOUT_APP.test(t)) return false;
  if (/^agenda\W*$/.test(t) || SHORT.test(t) || FREE.test(t)) return true;
  if (!OPENING.test(t) || !THING.test(t) || !MINE.test(t)) return false;
  // "Tenho consulta amanhã às 15h" tells something new; "Tenho consulta amanhã?" asks.
  return !/^(?:tenho|tem|ha)\b/.test(t) || (/\?\s*$/.test(text.trim()) && !/\b\d{1,2}\s*(?:h\b|h\d|:\d)/.test(t));
}

/** Days the question talks about; the next 7 days when it names none. */
export function agendaRange(text: string, nowMs: number, date: string | null = null): AgendaRange {
  const t = plain(text), day = (n: number) => spDay(nowMs + n * DAY), today = new Date(`${day(0)}T12:00:00Z`).getUTCDay();
  const one = (d: string, name: string) => ({ from: d, to: d, label: `${name}, ${br(d)}` });
  if (/\bdepois de amanha\b/.test(t)) return one(day(2), "depois de amanhã");
  if (/\bamanha\b/.test(t)) return one(day(1), "amanhã");
  if (/\bhoje\b/.test(t)) return one(day(0), "hoje");
  const toSunday = (7 - today) % 7;
  if (/\bfim de semana\b|\bfinal de semana\b/.test(t)) return { from: day(today === 0 ? 0 : 6 - today), to: day(toSunday), label: "fim de semana" };
  if (/\bsemana que vem\b|\bproxima semana\b/.test(t)) return { from: day(toSunday + 1), to: day(toSunday + 7), label: `semana que vem, ${br(day(toSunday + 1))} a ${br(day(toSunday + 7))}` };
  if (/\bsemana\b/.test(t)) return { from: day(0), to: day(toSunday), label: `esta semana, até ${br(day(toSunday))}` };
  const year = Number(day(0).slice(0, 4)), month = Number(day(0).slice(5, 7));
  const said = /\b(20\d{2})\b/.exec(t), named = MONTHS.findIndex(n => new RegExp(`\\b${n}\\b`).test(t)) + 1;
  const whole = (y: number, m: number) => {
    const p = `${y}-${String(m).padStart(2, "0")}`, end = new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10), from = `${p}-01`;
    return { from: from < day(0) && end >= day(0) ? day(0) : from, to: end, label: `${["janeiro", "fevereiro", "março"][m - 1] ?? MONTHS[m - 1]} de ${y}` };
  };
  if (named && !/\b\d{1,2} de\b/.test(t)) return whole(said ? Number(said[1]) : named < month ? year + 1 : year, named);
  if (/\bmes\b/.test(t)) return /\bque vem\b|\bproximo\b/.test(t) ? whole(month === 12 ? year + 1 : year, month % 12 + 1) : whole(year, month);
  if (said || /\bano\b/.test(t)) {
    const y = said ? Number(said[1]) : /\bque vem\b|\bproximo\b/.test(t) ? year + 1 : year;
    return { from: y === year ? day(0) : `${y}-01-01`, to: `${y}-12-31`, label: String(y) };
  }
  const w = WEEK.findIndex(n => new RegExp(`\\b${n}\\b`).test(t));
  if (w >= 0) return one(day((w - today + 7) % 7), WEEK_LABEL[w]);
  const m = /\b(\d{1,2})\/(\d{1,2})\b/.exec(t) ?? /\bdia (\d{1,2})\b/.exec(t);
  if (m) {
    for (let n = 0; n < 366; n++) { const d = day(n); if (Number(d.slice(8, 10)) === Number(m[1]) && (!m[2] || Number(d.slice(5, 7)) === Number(m[2]))) return { from: d, to: d, label: br(d) }; }
  }
  if (date && /^\d{4}-\d{2}-\d{2}$/.test(date) && Number.isFinite(Date.parse(date))) return { from: date, to: date, label: br(date) };
  return { from: day(0), to: day(6), label: "próximos 7 dias" };
}

export type AgendaRow = { title: string; startsAt: string };
export type AgendaFacts = { events: AgendaRow[]; tasks: { title: string; due: string }[]; next: AgendaRow | null };
const at = (iso: string) => { const d = new Date(Date.parse(iso) - 3 * 3_600_000).toISOString(); return { day: d.slice(0, 10), time: d.slice(11, 16) }; };
const weekday = (d: string) => WEEK_LABEL[new Date(`${d}T12:00:00Z`).getUTCDay()];

/** Only what the database returned. An empty day says so, and names the next commitment. */
export function agendaText(r: AgendaRange, f: AgendaFacts, nowMs: number): string {
  const many = r.from !== r.to, max = 15;
  const rows = [
    ...f.events.map(e => { const w = at(e.startsAt); return { key: `${w.day} ${w.time}`, line: `📅 ${many ? `${weekday(w.day)}, ${br(w.day)} às ` : ""}${w.time} · ${e.title}${Date.parse(e.startsAt) < nowMs ? " (já passou)" : ""}` }; }),
    ...f.tasks.map(x => ({ key: `${x.due} 99`, line: `✅ ${many ? `${weekday(x.due)}, ${br(x.due)} · ` : ""}${x.title} (tarefa)` })),
  ].sort((a, b) => a.key.localeCompare(b.key));
  if (rows.length) return [`*Sua agenda (${r.label})*`, ...rows.slice(0, max).map(x => x.line), rows.length > max ? `… e mais ${rows.length - max} no app.` : "", "", "Ver no app: https://www.myryra.com/dashboard"].filter((l, i, all) => l || i === all.length - 2).join("\n");
  const n = f.next && at(f.next.startsAt);
  return `Você não tem nada marcado (${r.label}).${n ? `\nSeu próximo compromisso: *${f.next!.title}*, ${weekday(n.day)}, ${br(n.day)} às ${n.time}.` : ""}`;
}
