// "Tá combinado": finds the date that works for most people. Pure and deterministic: same answers, same result. No AI.
export type Answer = { id: string; choices: number[]; costOk: boolean; minPeople: number | null };
export type Best = { option: number; people: number; included: string[] };

/** Who goes on one date: free that day, price fits, and nobody left asking for more people than there are. */
export function groupFor(option: number, answers: Answer[], hasCost: boolean): string[] {
  let group = answers.filter(a => a.choices.includes(option) && (!hasCost || a.costOk));
  for (;;) {
    const people = group.length + 1; // whoever created it always goes
    const next = group.filter(a => (a.minPeople ?? 0) <= people);
    if (next.length === group.length) return group.map(a => a.id);
    group = next;
  }
}

/** Best date: most people, then the earliest. Null while no date reaches the minimum. Past dates are ignored. */
export function bestDeal(options: string[], minPeople: number, answers: Answer[], hasCost: boolean, now = Date.now()): Best | null {
  let best: Best | null = null;
  options.forEach((at, i) => {
    if (Date.parse(at) <= now) return;
    const included = groupFor(i + 1, answers, hasCost);
    const people = included.length + 1;
    if (people >= minPeople && (!best || people > best.people)) best = { option: i + 1, people, included };
  });
  return best;
}

/** One hint for whoever created it, never about a person: price, dates/minimum, or how many answers are missing. */
export function dealHint(options: string[], minPeople: number, answers: Answer[], hasCost: boolean, now = Date.now()): { kind: "cost" } | { kind: "nofit" } | { kind: "missing"; n: number } | null {
  if (bestDeal(options, minPeople, answers, hasCost, now)) return null;
  if (hasCost && answers.length >= 3 && bestDeal(options, minPeople, answers, false, now)) return { kind: "cost" };
  const missing = minPeople - 1 - answers.length;
  return missing > 0 ? { kind: "missing", n: missing } : { kind: "nofit" };
}
