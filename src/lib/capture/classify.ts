/**
 * Quick capture: one line of text becomes a task, an event, an idea or a pointer to the right planet.
 * Pure and local on purpose: it works offline and costs no AI tokens. The person can always change the kind.
 */
export type CaptureKind = "task" | "event" | "idea" | "journey" | "lesson" | "concierge" | "routine";

export type Capture = {
  kind: CaptureKind;
  title: string;
  /** yyyy-mm-dd, for tasks. */
  dueDate: string | null;
  /** Local "yyyy-mm-ddTHH:MM", for events. */
  startsAt: string | null;
  priority: "Alta" | "Média" | "Normal";
};

const WEEKDAYS: Record<string, number> = {
  domingo: 0, segunda: 1, "segunda-feira": 1, terca: 2, "terça": 2, "terça-feira": 2, "terca-feira": 2, quarta: 3, "quarta-feira": 3,
  quinta: 4, "quinta-feira": 4, sexta: 5, "sexta-feira": 5, sabado: 6, "sábado": 6,
  sunday: 0, monday: 1, tuesday: 2, wednesday: 3, thursday: 4, friday: 5, saturday: 6,
};

function ymd(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function addDays(now: Date, days: number): Date {
  const d = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  d.setDate(d.getDate() + days);
  return d;
}

/** Removes a matched fragment and tidies spaces and dangling prepositions/punctuation. */
function cut(text: string, fragment: string): string {
  return text.replace(fragment, " ").replace(/\s+(na|no|em|on|at|às|as|a)\s*$/i, "").replace(/\s+/g, " ").trim().replace(/^[,;.\-–]\s*|[,;.\-–]\s*$/g, "").trim();
}

export function extractWhen(input: string, now = new Date()): { text: string; date: string | null; time: string | null } {
  let text = input;
  let date: string | null = null;
  let time: string | null = null;

  const rel = /(^|\s)(hoje|today|amanhã|amanha|tomorrow|depois de amanhã|depois de amanha)(?=$|[\s,;.!?])/i.exec(text);
  if (rel) {
    const w = rel[2].toLowerCase();
    date = ymd(addDays(now, w === "hoje" || w === "today" ? 0 : w.startsWith("depois") ? 2 : 1));
    text = cut(text, rel[0]);
  }
  if (!date) {
    const wd = /(^|\s)(?:na |no |next |on )?(domingo|segunda(?:-feira)?|ter[cç]a(?:-feira)?|quarta(?:-feira)?|quinta(?:-feira)?|sexta(?:-feira)?|s[aá]bado|sunday|monday|tuesday|wednesday|thursday|friday|saturday)(?=$|[\s,;.!?])/i.exec(text);
    if (wd) {
      const target = WEEKDAYS[wd[2].toLowerCase()];
      if (target !== undefined) {
        const diff = (target - now.getDay() + 7) % 7 || 7;
        date = ymd(addDays(now, diff));
        text = cut(text, wd[0]);
      }
    }
  }
  if (!date) {
    const dm = /(^|\s)(?:dia |em |on )?(\d{1,2})\/(\d{1,2})(?:\/(\d{4}))?(?=$|[\s,;.!?])/.exec(text);
    if (dm) {
      const day = Number(dm[2]); const month = Number(dm[3]);
      let year = dm[4] ? Number(dm[4]) : now.getFullYear();
      const probe = new Date(year, month - 1, day);
      if (!dm[4] && probe < addDays(now, 0)) year += 1;
      const d = new Date(year, month - 1, day);
      if (d.getMonth() === month - 1 && d.getDate() === day) { date = ymd(d); text = cut(text, dm[0]); }
    }
  }
  const tm = /(^|\s)(?:às |as |at |@)?(\d{1,2})(?:(?::|h)(\d{2})?|\s?(am|pm))(?=$|[\s,;.!?])/i.exec(text);
  if (tm) {
    let h = Number(tm[2]); const m = tm[3] ? Number(tm[3]) : 0;
    const ap = tm[4]?.toLowerCase();
    if (ap === "pm" && h < 12) h += 12;
    if (ap === "am" && h === 12) h = 0;
    if (h <= 23 && m <= 59) { time = `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`; text = cut(text, tm[0]); }
  }
  return { text, date, time };
}

const IDEA = /^(ideia|idéia|idea)\b[:\s-]*|^(e se|what if)\b/i;
const LESSON = /^(quero aprender|aprender|me ensin[ae]|me explica|estudar|learn|teach me)\b\s*(a |sobre |about )?/i;
const JOURNEY = /^(meu sonho [ée]|sonho:?|quero (conquistar|passar n[oa]|abrir (uma|um|minha|meu)|correr uma|juntar|comprar (uma|um|minha|meu) (casa|carro|apartamento)|morar (em|fora|no)|mudar de carreira|ser aprovad[oa])|my dream is|i want to (become|run a|open a|move to))/i;
const ROUTINE = /\b(todo dia|todos os dias|toda (segunda|ter[cç]a|quarta|quinta|sexta)|todo (s[aá]bado|domingo)|every (day|morning|night|monday|tuesday|wednesday|thursday|friday|saturday|sunday))\b/i;
const CONCIERGE = /\b(jantar|almo[cç]ar em|restaurante|reservar|reserva|hotel|hospedagem|uber|corrida|passagem|voo|dinner|restaurant|book a|flight)\b/i;
const URGENT = /(!{2,}|\burgente\b|\burgent\b|\bimportante\b)/i;

/** Classifies one captured line. `now` is injectable for tests. */
export function classifyCapture(raw: string, now = new Date()): Capture {
  const line = raw.replace(/\s+/g, " ").trim().slice(0, 300);
  const priority: Capture["priority"] = URGENT.test(line) ? "Alta" : "Normal";
  const clean = line.replace(URGENT, " ").replace(/\s+/g, " ").trim();

  if (IDEA.test(clean)) return { kind: "idea", title: clean.replace(/^(ideia|idéia|idea)\b[:\s-]*/i, "").trim() || clean, dueDate: null, startsAt: null, priority };
  if (LESSON.test(clean)) return { kind: "lesson", title: clean.replace(LESSON, "").trim() || clean, dueDate: null, startsAt: null, priority };
  if (JOURNEY.test(clean)) return { kind: "journey", title: clean.replace(/^(meu sonho [ée]|sonho:?|my dream is)\s*/i, "").trim() || clean, dueDate: null, startsAt: null, priority };
  if (ROUTINE.test(clean)) return { kind: "routine", title: clean, dueDate: null, startsAt: null, priority };
  if (CONCIERGE.test(clean)) return { kind: "concierge", title: clean, dueDate: null, startsAt: null, priority };

  const when = extractWhen(clean, now);
  const title = when.text || clean;
  if (when.time) {
    const day = when.date ?? ymd(now);
    return { kind: "event", title, dueDate: day, startsAt: `${day}T${when.time}`, priority };
  }
  return { kind: "task", title, dueDate: when.date, startsAt: null, priority };
}

export const CAPTURE_QUEUE_KEY = "myryra:capture-queue";
