import type { JourneyDraft } from "./create-journey-draft";

const normalize = (value: string) => value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim().replace(/\s+/g, " ").toLowerCase();

/**
 * Missions proposed when the person replans. A plan the MIKA wrote (no "Semana N:" / "Mês N:" of the automatic
 * model) keeps its own remaining missions, spread from today; swapping them for the generic model would throw
 * the content away. Automatic plans are rebuilt as before, without repeating what was completed.
 */
export function replanMissions(existing: { title: string; status: string }[], draft: JourneyDraft): { title: string; week: number }[] {
  const pending = existing.filter(m => m.status !== "completed");
  if (pending.length > 0 && pending.every(m => !/^(Semana|Mês) \d+:/.test(m.title)))
    return pending.map((m, i) => ({ title: m.title, week: Math.floor((i * draft.weeks) / pending.length) + 1 }));
  const done = new Set(existing.filter(m => m.status === "completed").map(m => normalize(m.title)));
  return draft.missions.filter(m => !done.has(normalize(m.title))).map(m => ({ title: m.title, week: m.week }));
}
