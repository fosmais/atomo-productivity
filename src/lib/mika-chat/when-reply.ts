import type { AgendaRange } from "./agenda-query";

/**
 * "05h", "amanhã às 15h", "dia 2": a message that is ONLY a day and/or an hour, answering "Que horas é?".
 * Pure (no I/O). Anything else in the message means it is not such an answer.
 */
export type WhenReply = { date: string | null; time: string | null };
const plain = (s: string) => s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/\s+/g, " ").trim();
const DAY = /\b(?:depois de amanha|amanha|hoje|(?:segunda|terca|quarta|quinta|sexta|sabado|domingo)(?:[- ]feira)?|\d{1,2}\/\d{1,2}(?:\/\d{2,4})?|dia \d{1,2}\b(?!\s*(?:h|:)))/;
const TIME = /\b(\d{1,2})(?:\s*h(?:oras?|rs?)?\s*(\d{2})?|:(\d{2})\s*(?:h(?:oras?|rs?)?)?)(?:\s*(?:e\s+)?(meia)\b)?(?:\s*(?:da|de)\s+(manha|tarde|noite|madrugada))?(?![\w:])/;
const FILLER = /\b(?:as|a|o|ao|no|na|dia|para|pra|pras|de|do|da|e|umas|la pelas|pode ser|vai ser|sera)\b|[\s,.;!?-]/g;

export function whenReply(text: string, dayOf: (s: string) => AgendaRange): WhenReply | null {
  let t = plain(text);
  if (t.length > 50 || !t) return null;
  let date: string | null = null, time: string | null = null;
  const d = DAY.exec(t);
  if (d) {
    const r = dayOf(d[0]);
    if (r.from !== r.to) return null;
    date = r.from; t = t.replace(d[0], " ");
  }
  const noon = /\bmeio[- ]dia( e meia)?\b/.exec(t), h = TIME.exec(t), bare = !d && /^(?:as )?(\d{1,2})$/.exec(t);
  if (noon) { time = noon[1] ? "12:30" : "12:00"; t = t.replace(noon[0], " "); }
  else if (h || bare) {
    let hour = Number((h ?? (bare as RegExpExecArray))[1]);
    if (h && (h[5] === "tarde" || h[5] === "noite") && hour >= 1 && hour < 12) hour += 12;
    const min = h ? h[2] ?? h[3] ?? (h[4] ? "30" : "00") : "00";
    if (hour > 23 || Number(min) > 59) return null;
    time = `${String(hour).padStart(2, "0")}:${min}`;
    t = h ? t.replace(h[0], " ") : "";
  }
  if (!date && !time) return null;
  // "E amanhã?" asks to see another day; it never moves what was just noted.
  if (!time && (/^(?:e|mas)\b/.test(plain(text)) || /\?\s*$/.test(text))) return null;
  return t.replace(FILLER, "") === "" ? { date, time } : null;
}

/** 1h to 6h without "da manhã" is usually the afternoon: say how to fix it, never guess. */
export const maybeAfternoon = (time: string, text: string) => /^0[1-6]:/.test(time) && !/manh|madrug/i.test(text) ? `${Number(time.slice(0, 2)) + 12}h${time.slice(3) === "00" ? "" : time.slice(3)}` : null;
/** "Sim", "não", "ok" alone: nothing to act on when the conversation is not kept. */
export const bareAnswer = (text: string) => /^(?:sim|s|nao|n|ok|okay|isso|quero|pode|pode ser|claro|beleza|certo)[\s.!]*$/.test(plain(text));
export const NEED_ALL = "Aqui eu não guardo a conversa, então me diga o pedido inteiro numa mensagem só. 💜 Por exemplo: *dentista 02/01 às 15h*, *anotar comprar pão* ou *o que tenho amanhã?*";
