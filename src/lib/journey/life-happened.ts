/**
 * "A vida aconteceu": detect when a journey fell behind so the MIKA can offer
 * a guilt-free reorganization. Pure function (no clock inside) for testability.
 */
export type LifeMission = { status: string; due_at?: string | null; completed_at?: string | null };
export type LifeHappened = { show: boolean; overdue: number; daysAway: number | null };

const DAY = 86_400_000;

export function detectLifeHappened(missions: LifeMission[], nowMs: number): LifeHappened {
  if (!missions.length || !Number.isFinite(nowMs)) return { show: false, overdue: 0, daysAway: null };
  const pending = missions.filter(m => m.status !== "completed");
  if (!pending.length) return { show: false, overdue: 0, daysAway: null };
  const overdue = pending.filter(m => {
    const due = m.due_at ? Date.parse(m.due_at) : NaN;
    return Number.isFinite(due) && due < nowMs - DAY; // more than a day late
  }).length;
  const lastDone = missions.reduce((max, m) => {
    const t = m.completed_at ? Date.parse(m.completed_at) : NaN;
    return Number.isFinite(t) && t > max ? t : max;
  }, 0);
  const daysAway = lastDone > 0 ? Math.floor((nowMs - lastDone) / DAY) : null;
  const show = overdue >= 2 || (daysAway !== null && daysAway >= 4);
  return { show, overdue, daysAway };
}
