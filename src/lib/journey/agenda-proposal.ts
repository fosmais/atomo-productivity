// "Meta → Agenda em 1 toque": pure scheduling proposal for journey missions.
// Proposes at most one mission per day inside the user's free time, in
// mission order, never after the journey target date. Nothing is written here:
// the user approves the proposal and the booking RPC enforces ownership,
// duplicates and calendar conflicts again in the database.

export type FreeInterval = { start: Date; end: Date };

export type AgendaMission = { id: string; title: string };

export type AgendaProposalItem = {
  missionId: string;
  title: string;
  startsAt: string; // ISO
  endsAt: string; // ISO
};

export type AgendaProposal = {
  items: AgendaProposalItem[];
  unscheduled: { missionId: string; title: string; reason: "no_free_slot" | "after_target_date" }[];
};

export type AgendaProposalOptions = {
  now: Date;
  /** Must match the booking RPC block (myryra_book_journey_lesson uses 20 minutes). */
  durationMinutes?: number;
  /** Free margin kept before and after the lesson. */
  bufferMinutes?: number;
  /** Earliest start relative to now. */
  leadMinutes?: number;
  /** Start times are aligned to this grid (minutes). */
  stepMinutes?: number;
  maxPerDay?: number;
  /** Journey target date (YYYY-MM-DD) interpreted in the user's time zone; inclusive. */
  targetDate?: string | null;
  timeZone?: string;
  maxItems?: number;
};

const MINUTE = 60_000;

function dayKey(date: Date, timeZone: string): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(date);
}

function alignUp(ms: number, stepMinutes: number): number {
  const step = stepMinutes * MINUTE;
  return Math.ceil(ms / step) * step;
}

export function proposeJourneyAgenda(
  missions: AgendaMission[],
  freeIntervals: FreeInterval[],
  options: AgendaProposalOptions,
): AgendaProposal {
  const duration = (options.durationMinutes ?? 20) * MINUTE;
  const buffer = (options.bufferMinutes ?? 10) * MINUTE;
  const lead = (options.leadMinutes ?? 30) * MINUTE;
  const step = options.stepMinutes ?? 15;
  const maxPerDay = Math.max(1, options.maxPerDay ?? 1);
  const timeZone = options.timeZone ?? "America/Sao_Paulo";
  const maxItems = Math.max(0, Math.min(options.maxItems ?? 10, 30));
  const earliest = options.now.getTime() + lead;
  if (!Number.isFinite(earliest) || duration <= 0) throw new Error("Parâmetros de agenda inválidos.");

  const intervals = freeIntervals
    .map(i => ({ start: i.start.getTime(), end: i.end.getTime() }))
    .filter(i => Number.isFinite(i.start) && Number.isFinite(i.end) && i.end > i.start)
    .sort((a, b) => a.start - b.start);

  const perDay = new Map<string, number>();
  const used: { start: number; end: number }[] = [];
  const items: AgendaProposalItem[] = [];
  const unscheduled: AgendaProposal["unscheduled"] = [];

  for (const mission of missions) {
    if (items.length >= maxItems) {
      unscheduled.push({ missionId: mission.id, title: mission.title, reason: "no_free_slot" });
      continue;
    }
    let placed: { start: number; end: number } | null = null;
    let blockedByTarget = false;
    for (const interval of intervals) {
      let start = alignUp(Math.max(interval.start + buffer, earliest), step);
      while (start + duration + buffer <= interval.end) {
        const end = start + duration;
        const key = dayKey(new Date(start), timeZone);
        if (options.targetDate && key > options.targetDate) { blockedByTarget = true; break; }
        const dayFull = (perDay.get(key) ?? 0) >= maxPerDay;
        const overlaps = used.some(u => start < u.end + buffer && end + buffer > u.start);
        if (!dayFull && !overlaps) { placed = { start, end }; break; }
        start += step * MINUTE;
      }
      if (placed || blockedByTarget) break;
    }
    if (!placed) {
      unscheduled.push({ missionId: mission.id, title: mission.title, reason: blockedByTarget ? "after_target_date" : "no_free_slot" });
      continue;
    }
    used.push(placed);
    const key = dayKey(new Date(placed.start), timeZone);
    perDay.set(key, (perDay.get(key) ?? 0) + 1);
    items.push({
      missionId: mission.id,
      title: mission.title,
      startsAt: new Date(placed.start).toISOString(),
      endsAt: new Date(placed.end).toISOString(),
    });
  }
  return { items, unscheduled };
}

/** Maps booking RPC errors (myryra_book_journey_lesson) to stable codes for the UI. */
export function bookingErrorCode(code: string | undefined): "conflict" | "already_scheduled" | "not_found" | "invalid_time" | "failed" {
  switch (code) {
    case "23P01": return "conflict";
    case "23505": return "already_scheduled";
    case "P0002": return "not_found";
    case "22023": return "invalid_time";
    default: return "failed";
  }
}
