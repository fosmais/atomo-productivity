import type { JourneyDraft, JourneyMission } from "./create-journey-draft";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** Planning is the MIKA's job: "liste os recursos", "crie um cronograma" are not a plan (user feedback, 22/12/2026). */
export function isHomeworkMission(title: string): boolean {
  const t = title.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  return /\b(list|identifi|pesquis|busc|reun|encontr|selecion|escolh|separ)\w*\b.{0,40}\b((recursos|materia(l|is)|fontes)\b.{0,20}\bestudo|topicos|conteudos)\b/.test(t) ||
    /\b(cri|mont|defin|elabor|faca|faz|organiz|revis|ajust)\w*\b.{0,30}\b(cronograma|plano de estudos?|planejamento|rotina de estudos?)\b/.test(t);
}

/** Short remark from the model shown to the person: plain text, no links. */
export function cleanPlanNote(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  const note = value.replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim();
  return !note || note.length > 300 || /https?:|www\./i.test(note) ? undefined : note;
}

/**
 * Validate model output as untrusted data. The model cannot set owner, status,
 * rewards, persistence identifiers, or confirmation flags.
 * A plan with a week missing or too many missions refused is rejected, never padded with generic text.
 */
export function validateGeneratedJourneyMissions(output: unknown, base: JourneyDraft, perWeek = 2): JourneyMission[] {
  if (!isRecord(output) || !Array.isArray(output.missions)) throw new Error("Resposta de jornadas inválida.");
  const expectedCount = base.weeks * perWeek;
  if (expectedCount > 104 || output.missions.length > expectedCount * 2) throw new Error("Quantidade de missões inválida.");
  const byWeek = new Map<number, string[]>();
  const seen = new Set<string>();
  for (const value of output.missions) {
    if (!isRecord(value) || typeof value.title !== "string" || !Number.isInteger(value.week)) continue;
    const week = value.week as number;
    if (week < 1 || week > base.weeks) continue;
    const title = value.title.trim().replace(/\s+/g, " ").replace(/^Semana \d+\s*[:\-–]\s*/i, "");
    if (!title || title.length > 160 || /[\u0000-\u001f\u007f]/.test(title) || isHomeworkMission(title) || seen.has(title.toLowerCase())) continue;
    const list = byWeek.get(week) ?? [];
    if (list.length < perWeek) { byWeek.set(week, [...list, title]); seen.add(title.toLowerCase()); }
  }
  const total = [...byWeek.values()].reduce((n, l) => n + l.length, 0);
  if (byWeek.size < base.weeks || total < Math.ceil(expectedCount * 0.75)) throw new Error("Jornada incompleta.");
  const missions: JourneyMission[] = [];
  for (let week = 1; week <= base.weeks; week++)
    (byWeek.get(week) ?? []).forEach((title, i) => missions.push({ id: `week-${week}-step-${i + 1}`, title, week, status: "pending" }));
  return missions;
}
