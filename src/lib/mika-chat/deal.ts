import { DEAL, centsOf, ddmm, linkIn, whenPt } from "../deals/rules";

/**
 * "Marca um churrasco com a turma, sábado ou domingo": a Tá combinado prepared in the chat for the person to confirm.
 * Pure (no I/O). Days are computed here, not by the model; the model only fills what the text leaves open.
 */
export type ChatDeal = { title: string; place: string; note: string; minPeople: number; costCents: number | null; replyBy: string; options: string[]; /** Nobody said the hour of some day. */ guessed: boolean };
type Turn = { role: "user" | "assistant"; text: string };

const plain = (s: string) => s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/\s+/g, " ").trim();
const GROUP = /\b(turma|galera|pessoal|amig[oa]s|grupo|familia|time|equipe|colegas|todo mundo|prim[oa]s|irma[os]s?|vizinhos)\b/;
const OPEN = /\b(melhor (?:data|dia|horario)|que dia (?:da|e melhor|todo)|quando (?:todo mundo|todos|cada um|o pessoal|a galera|a turma|der|da pra|da para|podem)|(?:ver|saber) (?:quem|quando|que dia)|vamos marcar|(?:achar|acha|escolher|combinar) (?:uma |a |um )?(?:data|dia)|cada um (?:pode|diz|escolhe))\b/;
const QUESTION = /^(?:como|o que|quanto|posso|da pra|qual|quais|por que|para que|pra que|onde)\b/;
const REMIND = /\b(?:me\s+)?(?:lembr\w*|avis(?:e|a|ar)\b|remind\w*)/;
const EDIT = /\b(?:tir[ae]\w*|remov\w*|menos|exceto|sem|nao|troc\w*|mud\w*|tambem|mais uma|adicion\w*|acrescent\w*)\b/;

const WEEK = ["domingo", "segunda", "terca", "quarta", "quinta", "sexta", "sabado"];
const MONTHS = ["janeiro", "fevereiro", "marco", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
const DAY = new RegExp([
  `\\b(?<week>${WEEK.join("|")})(?:s\\b|\\b)(?:[- ]feira)?(?:[\\s,(]+(?:dia\\s+)?(?<wd>\\d{1,2})(?:\\/(?<wm>\\d{1,2}))?(?!\\d|\\s*(?:h\\b|h\\d|:|da |hora)))?`,
  "\\b(?<d>\\d{1,2})\\/(?<m>\\d{1,2})(?:\\/\\d{2,4})?\\b",
  `\\b(?:dias?\\s+)(?<list>\\d{1,2}(?!\\d|h|:)(?:\\s*(?:,|e|ou)\\s*(?:dia\\s+)?\\d{1,2}(?!\\d|\\s*h|:))*)(?:\\s+de\\s+(?<lm>${MONTHS.join("|")}))?`,
  `\\b(?<nd>\\d{1,2})\\s+de\\s+(?<nm>${MONTHS.join("|")})\\b`,
  "\\b(?<rel>depois de amanha|amanha|hoje)\\b",
  "\\b(?<fds>fim de semana|final de semana|fds)\\b",
].join("|"), "g");
const TIME = /\b(?:(\d{1,2})(?:\s*h(?:oras?|rs?)?\s*(\d{2})?|:(\d{2})\s*h?)(?!\w)(?:\s+da\s+(manha|tarde|noite))?|(\d{1,2})\s+da\s+(manha|tarde|noite)|(meio[- ]dia))/g;

const day = 86_400_000;
const iso = (ms: number) => new Date(ms).toISOString().slice(0, 10);
const noon = (date: string) => Date.parse(`${date}T12:00:00Z`);
export const todayIn = (nowMs: number) => iso(nowMs - 3 * 3_600_000);

function real(y: number, m: number, d: number): string | null {
  const ms = Date.UTC(y, m - 1, d, 12), t = new Date(ms);
  return t.getUTCMonth() === m - 1 && t.getUTCDate() === d ? iso(ms) : null;
}
/** Day and month without a year: the next time it happens. */
function upcoming(d: number, m: number | null, today: string): string | null {
  const y = Number(today.slice(0, 4)), month = Number(today.slice(5, 7));
  if (m !== null) { const a = real(y, m, d); return a && a >= today ? a : real(y + 1, m, d); }
  const here = real(y, month, d);
  if (here && here >= today) return here;
  return month === 12 ? real(y + 1, 1, d) : real(y, month + 1, d);
}

type Found = { date: string; time: string | null; index: number };
/** Every day said in the text, with the hour that goes with it (one hour for all when only one is said). */
export function daysIn(text: string, nowMs: number): Found[] {
  const t = plain(text), today = todayIn(nowMs), base = noon(today), dow = new Date(base).getUTCDay();
  const nextWeek = /\b(?:semana que vem|proxima semana|outra semana|semana seguinte)\b/.test(t);
  // Weekdays are always in the future; "da semana que vem" counts from next Monday.
  const weekday = (w: number) => iso(nextWeek ? base + (((8 - dow) % 7 || 7) + ((w + 6) % 7)) * day : base + (((w - dow + 7) % 7) || 7) * day);
  const found: { date: string; index: number; end: number }[] = [];
  const add = (date: string | null, m: RegExpMatchArray) => { if (date) found.push({ date, index: m.index!, end: m.index! + m[0].length }); };
  for (const m of t.matchAll(DAY)) {
    const g = m.groups!;
    if (g.week) add(g.wd ? upcoming(+g.wd, g.wm ? +g.wm : null, today) : weekday(WEEK.indexOf(g.week)), m);
    else if (g.d) add(upcoming(+g.d, +g.m, today), m);
    else if (g.list) for (const n of g.list.matchAll(/\d+/g)) {
      const at = m.index! + m[0].indexOf(g.list) + n.index!;
      const date = upcoming(+n[0], g.lm ? MONTHS.indexOf(g.lm) + 1 : null, today);
      if (date) found.push({ date, index: at, end: at + n[0].length });
    }
    else if (g.nd) add(upcoming(+g.nd, MONTHS.indexOf(g.nm) + 1, today), m);
    else if (g.rel) add(iso(base + (g.rel === "hoje" ? 0 : g.rel === "amanha" ? 1 : 2) * day), m);
    else if (g.fds) { add(weekday(6), m); add(nextWeek || dow !== 6 ? weekday(0) : iso(base + 8 * day), m); }
  }
  // "sábado ou 16 às 13h": a loose number right after "ou" is a day too, never an hour, a price or people.
  for (let k = 0; k < found.length && found.length < 12; k++) {
    const tail = /^\s*(?:(?:as\s+)?\d{1,2}(?:\s*h\d{0,2}|:\d{2}))?\s*\bou\s+(?:o\s+|no\s+)?(\d{1,2})(?!\d|\s*(?:h\b|h\d|:|\/|de\s|da\s|horas|pessoas|reais))/.exec(t.slice(found[k].end));
    if (!tail) continue;
    const end = found[k].end + tail[0].length, date = upcoming(+tail[1], null, today);
    if (date && !found.some(f => f.index < end && f.end > end - tail[1].length)) found.push({ date, index: end - tail[1].length, end });
  }
  const times: { time: string; index: number }[] = [];
  for (const m of t.matchAll(TIME)) {
    let h = m[7] ? 12 : Number(m[1] ?? m[5]);
    const min = m[7] ? 0 : Number(m[2] ?? m[3] ?? 0), part = m[4] ?? m[6];
    if ((part === "tarde" || part === "noite") && h < 12) h += 12;
    if (h <= 23 && min <= 59) times.push({ time: `${String(h).padStart(2, "0")}:${String(min).padStart(2, "0")}`, index: m.index! });
  }
  return found.map(f => {
    const nextDay = Math.min(...found.filter(x => x.index > f.index).map(x => x.index), Infinity);
    const own = times.find(x => x.index >= f.end && x.index < nextDay);
    return { date: f.date, index: f.index, time: own?.time ?? times.find(x => x.index >= f.end)?.time ?? times.at(-1)?.time ?? null };
  });
}

/** Days joined by "ou", or an open "when can everybody", with a group: that is a Tá combinado, not a commitment. */
export function asksDeal(text: string): boolean {
  const t = plain(text);
  if (QUESTION.test(t) || REMIND.test(t)) return false;
  if (/\b(?:cria|criar|crie|faz|fazer|faca|monta|montar|monte|quero|prepara|prepare)\b.{0,20}\b(?:ta )?combinado\b/.test(t)) return true;
  if (!GROUP.test(t)) return false;
  if (OPEN.test(t)) return true;
  const days = daysIn(text, Date.UTC(2026, 0, 1, 15)).map(d => d.index);
  return days.length > 1 && /\bou\b/.test(t.slice(Math.min(...days), Math.max(...days)));
}
/** Worth sending the calendar to the model. */
export const nearDeal = (turns: Turn[]) => turns.some(t => t.role === "user" && (GROUP.test(plain(t.text)) || OPEN.test(plain(t.text)) || /\bcombin/.test(plain(t.text))));

const oneLine = (v: unknown, max: number) => (typeof v === "string" ? v.replace(/[\u0000-\u001f]/g, " ").replace(/\s+/g, " ").trim().slice(0, max).trim() : "");
const cap = (s: string) => (s ? s[0].toUpperCase() + s.slice(1) : s);

/** "Mika, marca um churrasco com a turma, sábado ou domingo" → "Churrasco com a turma". */
export function titleIn(raw: string): string {
  let s = oneLine(raw.normalize("NFC"), 300).replace(/^(?:(?:oi|ol[áa]|mika|por favor)[\s,!]+)+/i, "");
  s = s.replace(/^(?:(?:eu|quero|queria|vamos|pode|me ajuda a|criar|cria|crie|fazer|faz|fa[çc]a|montar|monta|monte|preparar|prepara|prepare|um|o|novo)\s+)*(?:t[áa] )?combinado(?=[\s:,-]|$)[\s:,-]*(?:(?:de|do|da|para|pra)\s+)?/i, "");
  const cut = s.search(/[,.;:!?]|\s(?:no|na|nos|em|para o|pro|dias?|sexta|s[áa]bado|domingo|segunda|ter[çc]a|quarta|quinta|amanh[ãa]|hoje|depois de|fim de semana|final de semana|[aà]s(?=\s*\d)|\d\S*)(?=[\s,-]|$)/i);
  if (cut > 0) s = s.slice(0, cut);
  s = s.replace(/^(?:(?:eu|quero|queria|preciso|vamos|bora|pode|me ajuda a|marcar|marca|marque|combinar|combina|combine|organizar|organiza|organize|fazer|faz|criar|cria|crie|um|uma|o|a|os|as)\s+)+/i, "").trim();
  return s.length >= 3 && /\p{L}{3}/u.test(s) && !/^(?:t[áa] )?combinado\b|^(?:data|dia)\b/i.test(s) ? cap(s).slice(0, DEAL.titleMax) : "";
}

const NOT_PLACE = /^(?:proxim|semana|fim|final|feriado|mesmo|melhor|dia|mes|ano|minha agenda|agenda|grupo|domingo|segunda|terca|quarta|quinta|sexta|sabado|janeiro|fevereiro|marco|abril|maio|junho|julho|agosto|setembro|outubro|novembro|dezembro|\d)/;
/** "no parque", "na casa da Ana": the place the person said, up to the next day, hour or comma. */
export function placeIn(raw: string): string {
  for (const m of oneLine(raw.normalize("NFC"), 500).matchAll(/\s(?:no|na|em)\s+([^,.;:!?]{3,})/gi)) {
    const p = m[1].replace(/\s(?:[aà]s\s*\d|dias?\s|\d|ou\s|e\s+(?:no|na)\s|com\s|n[oa]s?\s|para\s|pra\s|hoje|amanh[ãa]|depois de amanh[ãa]|domingo|segunda|ter[çc]a|quarta|quinta|sexta|s[áa]bado|fim de semana).*$/i, "").trim();
    if (p.length >= 3 && !NOT_PLACE.test(plain(p))) return cap(p).slice(0, DEAL.placeMax);
  }
  return "";
}

const guessHour = (title: string) => (/\b(jantar|janta|pizza|bar|cerveja|happy|balada|cinema|show|noite)\b/.test(plain(title)) ? "20:00" : "12:00");

/** The model's words are untrusted: a title and future days, or nothing. Missing pieces stay open on the card. */
export function toDeal(p: Record<string, unknown>, turns: Turn[], nowMs: number): ChatDeal | null {
  const last = [...turns].reverse().find(t => t.role === "user")?.text ?? "";
  const asked = asksDeal(last);
  if (p.route !== "deal" && !asked) return null;
  const items = Array.isArray(p.items) ? p.items.filter((i): i is Record<string, unknown> => !!i && typeof i === "object") : [];
  const title = [p.deal_title, titleIn(last), items[0]?.title].map(v => cap(oneLine(v, DEAL.titleMax))).find(x => x.length >= 3 && !linkIn(x)) ?? "";
  if (!title && !asked) return null;

  // "respondam até sexta" is the deadline, not one of the days.
  let deadline = "";
  const words = last.replace(/(?:respond\w*|respost\w*|prazo)[^,.;]{0,20}\bat[ée](?=\s)[^,.;]*/i, x => { deadline = x; return " "; });
  const said = daysIn(words, nowMs);
  const model = (Array.isArray(p.deal_options) ? p.deal_options : []).filter((i): i is Record<string, unknown> => !!i && typeof i === "object")
    .map(i => ({ date: typeof i.date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(i.date) && iso(noon(i.date) || 0) === i.date ? i.date : "", time: typeof i.time === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(i.time) ? i.time : null })).filter(i => i.date);
  // What the person just said wins; the model only answers for edits ("tira o domingo") and for earlier messages.
  const picked: { date: string; time: string | null }[] = said.length && (asked || (said.length >= model.length && !EDIT.test(plain(last)))) ? said : model;
  // One hour said for all of them, even when the model puts it on a single day.
  const hours = [...new Set(picked.filter(d => d.date >= todayIn(nowMs)).map(d => d.time).filter(Boolean))];
  const days = picked.map(d => ({ ...d, time: d.time ?? (hours.length === 1 ? hours[0] : null) }));
  const hour = guessHour(title);
  const options = [...new Set(days.map(d => `${d.date}T${d.time ?? hour}:00-03:00`))]
    .filter(o => { const ms = Date.parse(o); return ms > nowMs && ms <= nowMs + 365 * day; }).sort().slice(0, DEAL.options);

  const today = todayIn(nowMs), first = options[0]?.slice(0, 10), lastDay = options.at(-1)?.slice(0, 10);
  const until = daysIn(deadline, nowMs)[0]?.date ?? (typeof p.deal_reply_by === "string" && /^\d{4}-\d{2}-\d{2}$/.test(p.deal_reply_by) ? p.deal_reply_by : "");
  const replyBy = !first || !lastDay ? "" : until >= today && until <= lastDay ? until : [2, 1].map(n => iso(noon(first) - n * day)).find(d => d > today) ?? today;

  const everything = turns.filter(t => t.role === "user").map(t => plain(t.text)).join(" \n ");
  const min = /\b(?:minimo(?: de)?|pelo menos|no minimo)\s+(\d{1,2})\b/.exec(everything), price = /r\$\s*([\d.,]*\d)\s*(?:reais\s*)?(?:por pessoa|por cabeca|cada)/.exec(everything);
  // A place only when the person said it: the model may not suggest one here.
  const place = oneLine(p.deal_place, DEAL.placeMax);
  const people = min ? Number(min[1]) : 4;
  return {
    title, options, replyBy, note: "", guessed: options.length > 0 && days.some(d => !d.time),
    place: place && everything.includes(plain(place)) && !linkIn(place) ? place : linkIn(placeIn(last)) ? "" : placeIn(last),
    minPeople: people >= 2 && people <= DEAL.people ? people : 4,
    costCents: price ? centsOf(price[1]) : null,
  };
}

export const DEAL_RULE =
  "'deal' para combinar algo com um GRUPO quando a data ainda está em aberto: mais de um dia possível ('churrasco com a turma, sábado ou domingo') ou querer saber quando todos podem ('marca um futebol com a galera, vê o melhor dia'). A MIKA prepara um Tá combinado: um link para o grupo, em que cada um diz quando pode, sem criar conta. Preencha deal_title (curto, ex.: 'Churrasco da turma'), deal_options com TODOS os dias possíveis até agora na conversa ({date AAAA-MM-DD, time HH:MM ou null se a pessoa não disse}), deal_place só se ela disse, deal_reply_by só se ela disse. Compromisso com dia e hora já decididos, mesmo com amigos, continua em 'agenda'. Sem nenhum dia dito, use 'deal' com deal_options vazio. ";

/** Two weeks of real days, so the model never counts weekdays by itself. */
export const dealCalendar = (nowMs: number) => "Calendário: " + Array.from({ length: 15 }, (_, i) => {
  const ms = noon(todayIn(nowMs)) + i * day;
  return `${WEEK[new Date(ms).getUTCDay()]} ${iso(ms)}`;
}).join(", ") + ".";

/** Says the days, so a typed "sim" confirms something the person has read. */
export function dealAnswer(d: ChatDeal, english: boolean): string {
  if (!d.options.length) return english
    ? "Pick the possible days on the card below. Then just send the link to the group."
    : "Escolha no cartão abaixo os dias possíveis. Depois é só mandar o link no grupo, e cada um diz quando pode.";
  const when = english
    ? d.options.map(o => new Intl.DateTimeFormat("en-US", { timeZone: "America/Sao_Paulo", weekday: "long", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }).format(new Date(o)))
    : d.options.map(whenPt);
  return english
    ? `${d.title || "Group plan"}: ${when.join("; or ")}. Answers until ${d.replyBy}.${d.guessed ? " You didn't say the time, so please check it." : ""} If it's right, tap "Create group plan" (or answer yes). Then just send the link to the group.`
    : `${d.title || "Combinado"}: ${when.join("; ou ")}. O grupo responde até ${ddmm(d.replyBy)}.${d.guessed ? " Você não disse o horário, então confira esse." : ""} Se estiver certo, toque em "Criar combinado" (ou responda sim). Depois é só mandar o link no grupo.`;
}
