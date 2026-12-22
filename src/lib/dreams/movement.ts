// "Sonho em movimento": pure helpers for step budgets, small actions and the savings pace.
// No I/O here, so the rules can be unit-tested.

export const MAX_STEP_CENTS = 10_000_000_000; // R$ 100 milhões, the database limit
export const MAX_STEPS = 30;    // per save
export const MAX_LOADED = 500;  // per journey: real ones already pass 90 steps, and every step counts in the total
export const MAX_SUGGESTED = 15; // per request to MIKA
export const MAX_GOAL_CENTS = 100_000_000_000; // savings goal limit in the database
export const MINUTE_OPTIONS = [5, 10, 15, 30, 60] as const;

/** The closest option of the screen's menu, so the time shown is always the time saved. */
export const snapMinutes = (n: number): number => MINUTE_OPTIONS.reduce((best, m) => (Math.abs(m - n) < Math.abs(best - n) ? m : best), MINUTE_OPTIONS[0] as number);

/** Open steps first (that is where the work is), finished ones after; each keeps its number in the journey. */
export function ordered<S extends { status: string }>(steps: S[]): { step: S; number: number }[] {
  const all = steps.map((step, i) => ({ step, number: i + 1 }));
  return [...all.filter(x => x.step.status !== "completed"), ...all.filter(x => x.step.status === "completed")];
}
export function chunks<T>(list: T[], size: number): T[][] {
  return Array.from({ length: Math.ceil(list.length / size) }, (_, i) => list.slice(i * size, (i + 1) * size));
}

export type StepPlan = { missionId: string; costCents: number; smallAction: string | null; actionMinutes: number };
export type MovementMission = { id: string; title: string; status: string };

/** Whole cents between 0 and the limit; anything else is refused. */
export function costOf(value: unknown): number | null {
  const n = typeof value === "number" ? value : typeof value === "string" && /^\d{1,11}$/.test(value) ? Number(value) : NaN;
  return Number.isInteger(n) && n >= 0 && n <= MAX_STEP_CENTS ? n : null;
}

/** A short action that starts with a verb: 3–120 characters, one line, no links. */
export function smallActionOf(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const text = value.replace(/\s+/g, " ").trim().replace(/[.!]+$/, "");
  if (text.length < 3 || text.length > 120) return null;
  if (/https?:\/\/|www\.|\b[a-z0-9-]+\.(com|net|org|br|io)\b/i.test(text)) return null;
  return text;
}

export function minutesOf(value: unknown): number {
  const n = typeof value === "number" ? Math.round(value) : NaN;
  return Number.isFinite(n) ? Math.min(60, Math.max(5, n)) : 10;
}

/** Suggested costs are rounded to R$ 10 so they read as estimates, not quotes. */
export function roundEstimate(cents: number): number {
  if (!Number.isFinite(cents) || cents <= 0) return 0;
  return Math.min(MAX_STEP_CENTS, Math.round(cents / 1000) * 1000);
}

export type MovementSummary = {
  totalCents: number;
  remainingCents: number; // budget of steps not done yet
  pricedSteps: number;
  actions: number;
};

export function summarize(missions: MovementMission[], plans: StepPlan[]): MovementSummary {
  const byId = new Map(plans.map(p => [p.missionId, p]));
  let total = 0, remaining = 0, priced = 0, actions = 0;
  for (const m of missions) {
    const p = byId.get(m.id);
    if (!p) continue;
    total += p.costCents;
    if (m.status !== "completed") remaining += p.costCents;
    if (p.costCents > 0) priced++;
    if (p.smallAction) actions++;
  }
  return { totalCents: total, remainingCents: remaining, pricedSteps: priced, actions };
}

/** How much to put aside per week to reach the savings target by the dream date (null when there is no date or nothing missing). */
export function weeklySaving(targetCents: number, savedCents: number, targetDate: string | null, today: string): number | null {
  const missing = Math.max(0, targetCents - savedCents);
  if (!missing || !targetDate || !/^\d{4}-\d\d-\d\d$/.test(targetDate)) return null;
  const days = Math.round((Date.parse(`${targetDate}T12:00:00Z`) - Date.parse(`${today}T12:00:00Z`)) / 86_400_000);
  const weeks = Math.max(1, Math.ceil(days / 7));
  return Math.ceil(missing / weeks / 100) * 100;
}

/** Notes marker so a small action booked in the agenda can be recognised later. */
export const actionNotes = (journeyId: string, missionId: string) => `Sonho em movimento · Jornada ${journeyId} · missão ${missionId}.`;

/** An agenda slot for a small action: a valid future instant, within 60 days. */
export function slotOf(value: unknown, now: Date): Date | null {
  if (typeof value !== "string" || !/^\d{4}-\d\d-\d\dT\d\d:\d\d(:\d\d(\.\d+)?)?(Z|[+-]\d\d:\d\d)$/.test(value)) return null;
  const at = new Date(value);
  if (Number.isNaN(at.getTime())) return null;
  if (at.getTime() < now.getTime() - 5 * 60_000 || at.getTime() > now.getTime() + 60 * 86_400_000) return null;
  return at;
}
