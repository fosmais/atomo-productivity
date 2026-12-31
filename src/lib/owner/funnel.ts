// Owner funnel: pure helpers over the aggregated counts from public.myryra_owner_funnel.

export type FunnelWeek = { week: string; signups: number; journey: number; mission: number; lesson: number; d7_eligible: number; d7: number; paid: number };
export type FunnelTotals = { users: number; active_7d: number; paying_pro: number; paying_premium: number;
  /** Second week (days 7 to 14) of accounts with 14+ days; absent until the database function is updated. */
  week2_eligible?: number; week2_returned?: number; together_people?: number; together_week2_eligible?: number; together_week2_returned?: number };
export type Funnel = { generated_at: string; weeks: FunnelWeek[]; totals: FunnelTotals };

export const pct = (n: number, d: number) => (d > 0 ? Math.round((n / d) * 100) : null);

/** Estimated monthly recurring revenue in cents (yearly plans counted at their monthly price). */
export const mrrCents = (t: FunnelTotals) => t.paying_pro * 2990 + t.paying_premium * 4990;

export function sumWeeks(weeks: FunnelWeek[]): Omit<FunnelWeek, "week"> {
  const z = { signups: 0, journey: 0, mission: 0, lesson: 0, d7_eligible: 0, d7: 0, paid: 0 };
  for (const w of weeks) for (const k of Object.keys(z) as (keyof typeof z)[]) z[k] += Number(w[k]) || 0;
  return z;
}

/** The biggest drop between consecutive steps: where to act first. */
export function biggestDrop(t: Omit<FunnelWeek, "week">): { step: string; lost: number } | null {
  const steps: [string, number, number][] = [
    ["Cadastro → 1ª jornada", t.signups, t.journey],
    ["1ª jornada → 1ª missão provada", t.journey, t.mission],
    ["Volta no dia 7", t.d7_eligible, t.d7],
  ];
  let best: { step: string; lost: number } | null = null;
  for (const [step, from, to] of steps) {
    if (from <= 0) continue;
    const lost = Math.round(((from - to) / from) * 100);
    if (!best || lost > best.lost) best = { step, lost };
  }
  return best;
}
