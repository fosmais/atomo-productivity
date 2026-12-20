// Roteiro 7/7 — Simulador de Futuros (destaque do Premium): "e se eu andar mais rápido, ou pausar?"
// Pure arithmetic on the journey's own numbers (remaining missions, pace, deadline). No AI.

const DAY = 86_400_000;
export const DEFAULT_PER_WEEK = 2;

const iso = (ms: number) => new Date(ms).toISOString().slice(0, 10);
const dayStart = (d: Date) => Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
const parseDay = (d: string) => Date.UTC(Number(d.slice(0, 4)), Number(d.slice(5, 7)) - 1, Number(d.slice(8, 10)));

export type FutureInput = { remaining: number; perWeek: number; target: string | null; today?: Date; pauseDays?: number };
export type Future = { arrival: string; weeks: number; vsTarget: number | null };

/** Arrival for `remaining` missions at `perWeek` (1..7), after an optional pause. vsTarget > 0 = weeks late, < 0 = early. */
export function simulateFuture(input: FutureInput): Future {
  const perWeek = Math.min(7, Math.max(0.5, input.perWeek || DEFAULT_PER_WEEK));
  const start = dayStart(input.today ?? new Date()) + Math.max(0, input.pauseDays ?? 0) * DAY;
  const days = Math.max(0, Math.ceil((Math.max(0, input.remaining) / perWeek) * 7));
  const arrivalMs = start + days * DAY;
  const vsTarget = input.target && /^\d{4}-\d{2}-\d{2}/.test(input.target) ? Math.round((arrivalMs - parseDay(input.target)) / (7 * DAY)) || 0 : null;
  return { arrival: iso(arrivalMs), weeks: Math.ceil(days / 7), vsTarget };
}

export type Scenario = { id: "today" | "more" | "focus" | "pause"; label: string; perWeek: number; future: Future };

/** The four ready-made futures: today's pace, one more step a week, focus mode (2x) and a one-month pause. */
export function scenarios(remaining: number, observedPerWeek: number | null, target: string | null, today?: Date): Scenario[] {
  const base = Math.max(0.5, observedPerWeek ?? DEFAULT_PER_WEEK);
  const round = (n: number) => Math.round(n * 10) / 10;
  return [
    { id: "today", label: "No seu ritmo de hoje", perWeek: round(base), future: simulateFuture({ remaining, perWeek: base, target, today }) },
    { id: "more", label: "Com 1 passo a mais por semana", perWeek: round(Math.min(7, base + 1)), future: simulateFuture({ remaining, perWeek: base + 1, target, today }) },
    { id: "focus", label: "Modo foco (o dobro de passos)", perWeek: round(Math.min(7, base * 2)), future: simulateFuture({ remaining, perWeek: base * 2, target, today }) },
    { id: "pause", label: "Se pausar 1 mês", perWeek: round(base), future: simulateFuture({ remaining, perWeek: base, target, today, pauseDays: 30 }) },
  ];
}

export function vsTargetText(vs: number | null): string | null {
  if (vs === null) return null;
  if (vs === 0) return "na data da sua meta";
  const n = Math.abs(vs);
  return `${n} ${n === 1 ? "semana" : "semanas"} ${vs > 0 ? "depois" : "antes"} da sua meta`;
}
