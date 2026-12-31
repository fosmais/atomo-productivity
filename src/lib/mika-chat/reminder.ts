/**
 * "Me lembre daqui a 5 minutos": one reminder with a time, prepared for the person to confirm.
 * Pure (no I/O). Relative times are computed here, never by the model.
 */
export type Reminder = { title: string; at: string; email: boolean };
type Turn = { role: "user" | "assistant"; text: string };

const WORDS: Record<string, number> = { um: 1, uma: 1, dois: 2, duas: 2, tres: 3, quatro: 4, cinco: 5, seis: 6, sete: 7, oito: 8, nove: 9, dez: 10, quinze: 15, vinte: 20, trinta: 30, quarenta: 40, cinquenta: 50, a: 1, an: 1, one: 1, two: 2, three: 3, five: 5, ten: 10, fifteen: 15, twenty: 20, thirty: 30 };
const plain = (s: string) => s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
const RELATIVE = new RegExp(`\\b(?:daqui\\s+a?|daqui|dentro de|em|in)\\s+(\\d{1,3}|meia|half an|${Object.keys(WORDS).join("|")})\\s*(minutos?|mins?|horas?|hours?|hrs?|h|minutes?)\\b(\\s+e\\s+meia)?`);
const OWN_TIME = /\b(\d{1,2}\s*(?:h\b|h\d{2}|:\d{2}|horas?\b)|meio[- ]dia|meia[- ]noite|amanha|hoje|segunda|terca|quarta|quinta|sexta|sabado|domingo|dia \d{1,2}|\d{1,2}\/\d{1,2}|tomorrow|today|tonight|noon)/;
const ASKS = /\b(?:me\s+)?(?:lembr\w*|avis(?:e|a|ar)\b|remind\w*)/;
const YES = /^(?:sim|s|ok|okay|isso|pode(?: ser| marcar| criar| confirmar)?|confirmo|confirma(?:do|r)?|claro|quero|quero sim|yes|yep|sure)[\s.!]*$/;

export const saysYes = (s: string) => YES.test(plain(s.trim()));

/** Minutes in "daqui a 5 minutos", "em 2 horas", "daqui a meia hora"; null when there is none (or more than a week). */
export function relativeMinutes(s: string): number | null {
  const m = RELATIVE.exec(plain(s));
  if (!m) return null;
  const hour = /^h/.test(m[2]);
  if (m[1] === "meia" || m[1] === "half an") return hour ? 30 : null;
  const n = (/^\d/.test(m[1]) ? Number(m[1]) : WORDS[m[1]]) * (hour ? 60 : 1) + (hour && m[3] ? 30 : 0);
  return n >= 1 && n <= 7 * 1440 ? n : null;
}

/** The person is asking for (or confirming) one reminder "in N minutes". Looks back only inside the same request. */
export function askedRelative(turns: Turn[]): number | null {
  const last = [...turns].reverse().find(t => t.role === "user")?.text ?? "";
  if (!ASKS.test(plain(last)) && !saysYes(last)) return null;
  let asked = false;
  for (const t of [...turns].reverse()) {
    const text = plain(t.text);
    if (t.role === "assistant") { if (/\b(salvei|marcado para|set for)\b/.test(text)) return null; continue; }
    // "30 min antes" belongs to a commitment: that is the agenda card's job.
    if (/\bantes\b|\bbefore\b/.test(text)) return null;
    asked ||= ASKS.test(text);
    const minutes = relativeMinutes(t.text);
    if (minutes !== null) return asked ? minutes : null;
    if (OWN_TIME.test(text) || (!ASKS.test(text) && !saysYes(t.text))) return null;
  }
  return null;
}

/** São Paulo date and wall time → UTC ms; NaN when the date or the time is not real. */
function spTime(date: unknown, time: unknown): number {
  if (typeof date !== "string" || typeof time !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) return NaN;
  const ms = Date.parse(`${date}T${time}:00-03:00`);
  return Number.isFinite(ms) && new Date(ms - 3 * 3_600_000).toISOString().slice(0, 10) === date ? ms : NaN;
}

const label = (v: unknown) => (typeof v === "string" ? v.replace(/[\u0000-\u001f]/g, " ").replace(/\s+/g, " ").trim().slice(0, 120) : "");

/** The model's words are untrusted: valid title and a time in the future, or no reminder at all. */
export function toReminder(p: Record<string, unknown>, turns: Turn[], nowMs: number, english = false): Reminder | null {
  const items = Array.isArray(p.items) ? p.items.filter((i): i is Record<string, unknown> => !!i && typeof i === "object") : [];
  if (items.length > 1) return null;
  const minutes = askedRelative(turns);
  if (minutes === null && p.route !== "reminder") return null;
  const item = items[0] ?? {};
  const at = minutes !== null ? Math.ceil((nowMs + minutes * 60_000) / 60_000) * 60_000
    : spTime(item.date, item.time);
  if (!Number.isFinite(at) || at <= nowMs || at > nowMs + 366 * 86_400_000) return null;
  const title = [item.title, p.task_title, p.routine_title].map(label).find(x => x.length >= 2) ?? (english ? "Reminder" : "Lembrete");
  return { title, at: new Date(at).toISOString(), email: true };
}

export const REMINDER_RULE =
  "'reminder' quando a pessoa pedir UM lembrete ou aviso avulso com horário ou tempo relativo ('me lembre daqui a 5 minutos', 'me lembre às 15h de ligar para o João', 'me avisa por e-mail amanhã cedo'): preencha items com UM objeto kind='event', title com o que lembrar (se ela não disser, 'Lembrete'), date e time. O lembrete chega por e-mail, neste celular (com avisos ligados) e no Telegram conectado: nunca diga que não dá para enviar por e-mail. Sem horário nenhum, pergunte quando. Compromisso com aviso antes continua em 'agenda'. ";

// No card on the screen means nothing exists: these words would be a false promise.
const CLAIMS_READY = /\b(prepar(?:ei|ado|ada|ados|adas)|(?:lembrete|aviso|tarefa|compromisso)s?\b[^.!?]{0,60}\b(?:criad|salv|marcad|programad|agendad|configurad|pront)[oa]s?|vou te (?:lembrar|avisar)|te lembro|reminder (?:is )?(?:set|ready|created)|I(?:['’]ll| will) remind you)\b/i;
export const claimsReady = (answer: string) => CLAIMS_READY.test(answer);
export const reminderAnswer = (english: boolean) => english
  ? "Check the reminder below and tap \"Set reminder\" (or answer yes). It only counts after that."
  : "Confira o lembrete abaixo e toque em \"Marcar lembrete\" (ou responda sim). Só vale depois disso.";

/** "Me lembre ..." in a message; "30 min antes" belongs to a commitment, not to a loose reminder. */
export const asksReminder = (s: string) => ASKS.test(plain(s)) && !/\b(antes|before)\b/.test(plain(s));

/** WhatsApp/Telegram: "me lembre daqui a 5 minutos de beber água" → title and minutes, without the AI. */
export function chatReminder(raw: string): { title: string; minutes: number } | null {
  const text = raw.normalize("NFC").replace(/\s+/g, " ").trim();
  const minutes = askedRelative([{ role: "user", text }]);
  const m = RELATIVE.exec(plain(text));
  if (minutes === null || !m) return null;
  // Accents are removed one to one, so the positions still match the original text.
  const rest = `${text.slice(0, m.index)} ${text.slice(m.index + m[0].length)}`
    .replace(/^(?:(?:oi|ol[áa]|mika|por favor)[,! ]+)*/i, "")
    .replace(/(?:^|\s)(?:(?:pode|voc[êe] pode|quero que (?:voc[êe] )?)\s+)?(?:me\s+)?(?:lembr(?:e|a|ar|es)|avis(?:e|a|ar))(?:-me)?(?=\s|$|[,.!?:])/i, " ")
    .replace(/\s(?:por favor|por e-?mail|no (?:meu )?(?:celular|telegram|whatsapp)|aqui)(?=\s|$|[,.!?])/gi, " ")
    .replace(/\s+/g, " ").replace(/^[\s,.:;!?-]+|[\s,.:;!?-]+$/g, "")
    .replace(/^(?:(?:de|que|para|pra|sobre|eu|tenho que|preciso)\s+)+/i, "").replace(/^(?:de|que|para|pra)$/i, "").trim().slice(0, 120);
  return { title: rest.length >= 2 ? rest[0].toUpperCase() + rest.slice(1) : "Lembrete", minutes };
}
