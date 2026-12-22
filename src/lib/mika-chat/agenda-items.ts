/**
 * Several commitments/tasks in one MIKA message ("natação 9h45, manicure 12h, visita 14h").
 * Pure (no I/O): the AI output is untrusted, so everything is validated here before a card is shown or a row is written.
 */
export const LEAD_MINUTES = [5, 10, 15, 30, 60, 1440] as const; // same values as ReminderLeadMinutes
export type Lead = (typeof LEAD_MINUTES)[number];
export type AgendaItem = {
  kind: "event" | "task";
  title: string;
  date: string | null;    // AAAA-MM-DD, São Paulo; always set on events
  time: string | null;    // HH:MM; always set on events, never on tasks
  location: string | null;
  remindMinutes: Lead | null; // null on tasks
};
export const MAX_AGENDA_ITEMS = 10;

const text = (v: unknown, max: number) => (typeof v === "string" ? v.replace(/[\u0000-\u001f]/g, " ").replace(/\s+/g, " ").trim().slice(0, max) : "");
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

export function isRealDate(v: unknown): v is string {
  if (typeof v !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return false;
  const d = new Date(`${v}T12:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === v;
}

/** São Paulo wall time → UTC ms. */
export const startMs = (date: string, time: string) => Date.parse(`${date}T${time}:00-03:00`);

function nearestLead(v: unknown, fallback: Lead): Lead {
  if (typeof v !== "number" || !Number.isFinite(v) || v <= 0) return fallback;
  return LEAD_MINUTES.reduce((best, m) => (Math.abs(m - v) < Math.abs(best - v) ? m : best), LEAD_MINUTES[0] as Lead);
}

/** The longest allowed lead, up to the one asked, that is still in the future; null when it is too late for any. */
export function feasibleLead(start: number, wanted: Lead | null, nowMs: number): Lead | null {
  if (wanted === null) return null;
  return [...LEAD_MINUTES].reverse().find(m => m <= wanted && start - m * 60_000 > nowMs) ?? null;
}

export function parseAgendaItems(raw: unknown): AgendaItem[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const out: AgendaItem[] = [];
  for (const entry of raw) {
    if (!entry || typeof entry !== "object") continue;
    const p = entry as Record<string, unknown>;
    const title = text(p.title, 120);
    if (title.length < 2 || !/[\p{L}\p{N}]/u.test(title)) continue;
    const date = isRealDate(p.date) ? p.date : null;
    const time = typeof p.time === "string" && TIME.test(p.time) ? p.time : null;
    // Without day AND time it cannot be on the agenda: it stays a task, and the card shows "sem horário".
    const event = p.kind === "event" && date !== null && time !== null;
    const location = text(p.location, 200) || null;
    const item: AgendaItem = {
      kind: event ? "event" : "task", title, date, time: event ? time : null, location: event ? location : null,
      remindMinutes: event ? nearestLead(p.remind_minutes, location ? 60 : 30) : null,
    };
    const key = [item.title.toLowerCase(), item.date, item.time].join("|");
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(item);
    if (out.length === MAX_AGENDA_ITEMS) break;
  }
  return out.sort((a, b) => `${a.date ?? "9999"} ${a.time ?? "99:99"}`.localeCompare(`${b.date ?? "9999"} ${b.time ?? "99:99"}`));
}

// The model only prepares a card; it must never say that something was already saved.
const CLAIMS_SAVED = /\b(anotei|criei|agendei|marquei|salvei|registrei|adicionei|programei|coloquei|vou (?:anotar|criar|agendar|marcar|salvar|registrar|adicionar|programar))\b|\bI(?:['’]ve| have|['’]ll| will)? (?:just )?(?:created?|saved?|scheduled?|added|add|noted?|set up)\b/i;
export const claimsSaved = (answer: string) => CLAIMS_SAVED.test(answer);

export function preparedAnswer(count: number, english: boolean): string {
  if (english) return count === 1 ? "I prepared this for you. Check it and tap the button below: nothing is saved until you do." : `I prepared ${count} items for you. Check the times and tap "Save all": nothing is saved until you do.`;
  return count === 1 ? "Preparei para você. Confira e toque no botão abaixo: só fica salvo depois disso." : `Preparei ${count} itens para você. Confira os horários e toque em "Salvar tudo": só fica salvo depois disso.`;
}
export const nothingSavedAnswer = (english: boolean) => english
  ? "I haven't saved anything yet. Tell me what each item is, the day and the time, and I'll prepare them all for you to confirm."
  : "Ainda não salvei nada. Me diga o que é cada item, o dia e o horário, e eu preparo todos para você confirmar.";

export const MIKA_AGENDA_RULE =
  "'agenda' para compromissos com dia e horário (consulta, aula, natação, manicure, visita, reunião) e SEMPRE que a mensagem ou a conversa trouxer mais de um compromisso ou tarefa: preencha items com UM objeto para CADA um, sem juntar nem omitir nenhum (3 compromissos = 3 items, mais o preparo, se houver). Cada item: kind='event' se tem dia e horário, 'task' se não tem horário; title curto com o nome do item (nunca 'Lembretes' ou 'Compromissos'); date AAAA-MM-DD; time HH:MM ou null; location só se a pessoa disse; remind_minutes (5, 10, 15, 30, 60 ou 1440) com folga para se arrumar e se deslocar: some o tempo de deslocamento dito e pelo menos 15 min, e use 60 para ir a outro lugar sem tempo informado. Preparo antes de um compromisso ('preciso organizar as coisas antes') é um item próprio, kind='event', cerca de 1 hora antes de sair. " +
  "Dia único (hoje, amanhã, 22/12) NUNCA é 'routine': rotina só se a pessoa pedir algo que se repete. Se a pessoa corrigir você, monte de novo a lista completa com tudo o que ela disse na conversa, menos o que já aparece como 'Salvei'. Se ela pedir para organizar o dia sem dizer os compromissos, use route='support' e pergunte quais são e a que horas. ";

export type SaveResult = { state: "saved" | "no_reminder"; lead: Lead | null } | { state: "error"; error: string };
export type SaveDeps = {
  now: () => number;
  saveTask: (title: string, date: string | null) => Promise<unknown>;
  saveEvent: (e: { title: string; startsAt: string; endsAt: string; location?: string; notes: string }) => Promise<string>;
  remind: (eventId: string, lead: Lead) => Promise<unknown>;
};

/** Writes one item of the card. "error" means nothing was written, so trying again never duplicates. */
export async function saveAgendaItem(i: AgendaItem, deps: SaveDeps): Promise<SaveResult> {
  try {
    if (i.kind === "task") { await deps.saveTask(i.title, i.date); return { state: "saved", lead: null }; }
    const start = startMs(i.date ?? "", i.time ?? "");
    if (!Number.isFinite(start)) return { state: "error", error: "Informe o horário." };
    if (start <= deps.now()) return { state: "error", error: "Esse horário já passou." };
    const eventId = await deps.saveEvent({ title: i.title, startsAt: new Date(start).toISOString(), endsAt: new Date(start + 3_600_000).toISOString(), location: i.location ?? undefined, notes: "Criado pela MIKA" });
    // From here the event exists: a reminder problem must never make a retry create it twice.
    if (i.remindMinutes === null) return { state: "saved", lead: null };
    const lead = feasibleLead(start, i.remindMinutes, deps.now());
    if (lead === null) return { state: "no_reminder", lead: null };
    try { await deps.remind(eventId, lead); return { state: "saved", lead }; } catch { return { state: "no_reminder", lead: null }; }
  } catch { return { state: "error", error: "Não foi possível salvar este item." }; }
}
