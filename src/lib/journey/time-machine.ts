// Time Machine: "o custo de não começar". Pure arithmetic, no AI: how many hours the person
// dedicates to the dream if they start today versus later, at the pace they just chose.

export const MINUTE_CHOICES = [10, 20, 30, 60] as const;
const WEEKS_PER_MONTH = 52 / 12;
const DAY_MS = 24 * 60 * 60 * 1000;

export type TimeMachineInput = {
  /** Days per week the person said they can (1..7). Ignored when monthly. */
  daysPerWeek: number;
  /** "1x por mês" pace. */
  monthly?: boolean;
  minutesPerSession: number;
  /** Optional target date (YYYY-MM-DD). */
  targetDate?: string;
  /** For tests. */
  today?: Date;
};

export type TimeMachineResult = {
  /** Hours in one year starting today. */
  yearNow: number;
  /** Hours in the same year if the start is pushed 6 months. */
  yearLater: number;
  /** Hours until the target date starting today and starting in 1 month (null without a valid future date). */
  target: { now: number; later: number; days: number } | null;
};

const hours = (sessions: number, minutes: number) => Math.round((Math.max(0, sessions) * minutes) / 60);

function sessionsIn(months: number, input: TimeMachineInput): number {
  if (months <= 0) return 0;
  if (input.monthly) return Math.floor(months);
  const days = Math.min(7, Math.max(1, Math.round(input.daysPerWeek)));
  return Math.floor(months * WEEKS_PER_MONTH * days);
}

export function costOfWaiting(input: TimeMachineInput): TimeMachineResult {
  const minutes = Math.min(240, Math.max(5, Math.round(input.minutesPerSession)));
  const yearNow = hours(sessionsIn(12, input), minutes);
  const yearLater = hours(sessionsIn(6, input), minutes);
  let target: TimeMachineResult["target"] = null;
  if (input.targetDate && /^\d{4}-\d{2}-\d{2}$/.test(input.targetDate)) {
    const today = input.today ?? new Date();
    const start = Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate());
    const [y, m, d] = input.targetDate.split("-").map(Number);
    const days = Math.round((Date.UTC(y, m - 1, d) - start) / DAY_MS);
    if (days > 0) {
      const months = days / (365 / 12);
      target = { now: hours(sessionsIn(months, input), minutes), later: hours(sessionsIn(months - 1, input), minutes), days };
    }
  }
  return { yearNow, yearLater, target };
}
