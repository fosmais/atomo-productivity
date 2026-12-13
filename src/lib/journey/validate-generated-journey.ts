import type { JourneyDraft, JourneyMission } from "./create-journey-draft";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/**
 * Validate model output as untrusted data. The model cannot set owner, status,
 * rewards, persistence identifiers, or confirmation flags.
 * This is a validation building block; it does not save or activate AI drafts.
 */
export function validateGeneratedJourneyMissions(
  output: unknown,
  base: JourneyDraft,
): JourneyMission[] {
  if (!isRecord(output) || !Array.isArray(output.missions)) {
    throw new Error("Resposta de jornadas inválida.");
  }
  const expectedCount = base.weeks * 2;
  if (expectedCount > 104 || output.missions.length > expectedCount * 2) {
    throw new Error("Quantidade de missões inválida.");
  }
  // Keep up to 2 valid AI missions per week; a week the AI left short is completed with the
  // predictable draft's own mission, so a slightly-off answer still becomes a full plan.
  const byWeek = new Map<number, string[]>();
  for (const value of output.missions) {
    if (!isRecord(value) || typeof value.title !== "string" || !Number.isInteger(value.week)) continue;
    const week = value.week as number;
    if (week < 1 || week > base.weeks) continue;
    const title = value.title.trim().replace(/\s+/g, " ");
    if (!title || title.length > 160 || /[\u0000-\u001f\u007f]/.test(title)) continue;
    const list = byWeek.get(week) ?? [];
    if (list.length < 2) byWeek.set(week, [...list, title]);
  }
  const fromAi = [...byWeek.values()].reduce((n, l) => n + l.length, 0);
  if (fromAi < Math.ceil(expectedCount * 0.75)) throw new Error("Jornada incompleta.");
  const missions: JourneyMission[] = [];
  for (let week = 1; week <= base.weeks; week++) {
    const ai = byWeek.get(week) ?? [];
    const fallback = base.missions.filter(m => m.week === week).map(m => m.title);
    const titles = [...ai, ...fallback.slice(ai.length)].slice(0, 2);
    if (titles.length < 2) throw new Error("Jornada incompleta.");
    titles.forEach((title, i) => missions.push({ id: `week-${week}-${i === 0 ? "plan" : "review"}`, title, week, status: "pending" }));
  }
  missions.sort((a, b) => a.week - b.week || a.id.localeCompare(b.id));
  return missions;
}
