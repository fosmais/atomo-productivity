// "Voltar rápido": a forgiving streak counted in weeks (one proven mission per week keeps it),
// medals for milestones and the comeback state after a few idle days. Pure functions.

const DAY = 86_400_000;
const SP = 3 * 3_600_000;

/** Monday-based week index in São Paulo time. */
export function weekIndex(ms: number): number {
  const local = ms - SP;
  const days = Math.floor(local / DAY);
  // 1970-01-01 was a Thursday: shift so weeks start on Monday.
  return Math.floor((days + 3) / 7);
}

/** Consecutive weeks (ending this week or last week) with at least one completed mission. */
export function weeksStreak(completedIso: string[], nowMs: number): number {
  const weeks = new Set(completedIso.map(d => Date.parse(d)).filter(Number.isFinite).map(weekIndex));
  let w = weekIndex(nowMs);
  if (!weeks.has(w)) w -= 1; // this week is still open: last week keeps the streak alive
  let n = 0;
  while (weeks.has(w)) { n++; w--; }
  return n;
}

export const MEDALS = [
  { weeks: 2, name: "Bronze", emoji: "🥉" },
  { weeks: 4, name: "Prata", emoji: "🥈" },
  { weeks: 8, name: "Ouro", emoji: "🥇" },
  { weeks: 12, name: "Diamante", emoji: "💎" },
] as const;

export function medalFor(streak: number) {
  const earned = [...MEDALS].reverse().find(m => streak >= m.weeks) ?? null;
  const next = MEDALS.find(m => streak < m.weeks) ?? null;
  return { earned, next, weeksToNext: next ? next.weeks - streak : 0 };
}

/** Days since the last proof; null when there is none yet. */
export function idleDays(completedIso: string[], nowMs: number): number | null {
  const last = Math.max(...completedIso.map(d => Date.parse(d)).filter(Number.isFinite));
  return Number.isFinite(last) ? Math.floor((nowMs - last) / DAY) : null;
}

/** Comeback window: gentle nudge after 2 idle days, stop after 10 (no nagging). */
export const isComeback = (idle: number | null) => idle !== null && idle >= 2 && idle <= 10;

/** São Paulo calendar date (YYYY-MM-DD). */
export const spDate = (ms: number) => new Date(ms - SP).toISOString().slice(0, 10);

/**
 * Piloto automático: overdue pending missions move forward, one per day starting today,
 * so they never pile up on a single day. Returns new due dates by mission id.
 */
export function reschedulePlan(overdue: { id: string; due_at: string }[], nowMs: number): Map<string, string> {
  const today = Date.parse(spDate(nowMs) + "T15:00:00Z"); // 12:00 in São Paulo
  const sorted = [...overdue].sort((a, b) => Date.parse(a.due_at) - Date.parse(b.due_at));
  return new Map(sorted.map((m, i) => [m.id, new Date(today + i * DAY).toISOString()]));
}

/**
 * Continuidade diária (roteiro 4/7): the last `n` São Paulo days, oldest first, each marked
 * when at least one mission was completed that day. The last entry is today.
 */
export function lastDays(completedIso: string[], nowMs: number, n = 7): { date: string; done: boolean }[] {
  const days = new Set(completedIso.map(d => Date.parse(d)).filter(Number.isFinite).map(spDate));
  return Array.from({ length: n }, (_, i) => {
    const date = spDate(nowMs - (n - 1 - i) * DAY);
    return { date, done: days.has(date) };
  });
}
