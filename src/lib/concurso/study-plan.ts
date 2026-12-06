import type { JourneyDraft, JourneyMission } from "@/lib/journey/create-journey-draft";
import type { ConcursoSubject } from "./edital";

export type ConcursoPlanInput = { contest: string; examDate: string; subjects: ConcursoSubject[] };

/**
 * Deterministic study plan: weeks until the exam, study weeks split by subject weight
 * (largest-remainder), topics advance in order, and the final weeks are reserved for
 * full mock exams and review. Always 2 missions per week (journey snapshot contract).
 */
export function buildConcursoDraft(input: ConcursoPlanInput, today = new Date()): JourneyDraft & { allocation: Array<{ subject: string; weeks: number }> } {
  const exam = new Date(input.examDate + "T12:00:00Z");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.examDate) || Number.isNaN(exam.getTime())) throw new Error("Data da prova inválida.");
  const start = Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate());
  const diff = exam.getTime() - start;
  if (diff < 7 * 86_400_000) throw new Error("A prova precisa estar a pelo menos 1 semana de hoje.");
  const weeks = Math.max(2, Math.min(52, Math.floor(diff / (7 * 86_400_000))));
  const subjects = input.subjects.filter(s => s.name.trim()).slice(0, 20);
  if (subjects.length === 0) throw new Error("Inclua pelo menos uma matéria.");

  const reserved = weeks >= 8 ? 2 : 1;            // final mock + review weeks
  const studyWeeks = weeks - reserved;
  const totalWeight = subjects.reduce((s, x) => s + x.weight, 0);
  // Largest remainder, with every subject getting at least one week when possible.
  const base = subjects.map(s => Math.floor((s.weight / totalWeight) * studyWeeks));
  let assigned = base.reduce((a, b) => a + b, 0);
  const order = subjects.map((s, i) => ({ i, rem: (s.weight / totalWeight) * studyWeeks - base[i] })).sort((a, b) => b.rem - a.rem || subjects[b.i].weight - subjects[a.i].weight);
  for (let k = 0; assigned < studyWeeks; k = (k + 1) % order.length) { base[order[k].i] += 1; assigned += 1; }
  if (studyWeeks >= subjects.length) {
    for (let i = 0; i < base.length; i++) if (base[i] === 0) {
      const donor = base.indexOf(Math.max(...base)); base[donor] -= 1; base[i] += 1;
    }
  }

  // Interleave subjects (heaviest first) so the same subject does not fill consecutive weeks.
  const remaining = [...base];
  const schedule: number[] = [];
  let last = -1;
  while (schedule.length < studyWeeks) {
    const candidates = remaining.map((n, i) => ({ i, n })).filter(c => c.n > 0).sort((a, b) => b.n - a.n || subjects[b.i].weight - subjects[a.i].weight);
    const pick = candidates.find(c => c.i !== last) ?? candidates[0];
    schedule.push(pick.i); remaining[pick.i] -= 1; last = pick.i;
  }

  const topicCursor = subjects.map(() => 0);
  const missions: JourneyMission[] = [];
  const cut = (t: string) => t.slice(0, 160);
  schedule.forEach((si, idx) => {
    const week = idx + 1;
    const s = subjects[si];
    const topic = s.topics.length ? s.topics[topicCursor[si]++ % s.topics.length] : "visão geral e pontos mais cobrados";
    missions.push({ id: `week-${week}-study`, title: cut(`Semana ${week}: Estudar ${s.name} — ${topic}`), week, status: "pending" });
    missions.push({ id: `week-${week}-questions`, title: cut(`Semana ${week}: Resolver questões de ${s.name} e revisar os erros`), week, status: "pending" });
  });
  const heaviest = [...subjects].sort((a, b) => b.weight - a.weight).slice(0, 3).map(s => s.name).join(", ");
  for (let r = 0; r < reserved; r++) {
    const week = studyWeeks + r + 1;
    const final = r === reserved - 1;
    missions.push({ id: `week-${week}-mock`, title: cut(`Semana ${week}: ${final ? "Último simulado completo no horário da prova" : "Simulado completo cronometrado"}`), week, status: "pending" });
    missions.push({ id: `week-${week}-review`, title: cut(`Semana ${week}: ${final ? "Revisão final leve e descanso antes da prova" : `Revisar os erros do simulado, com foco em ${heaviest}`}`), week, status: "pending" });
  }
  const plannedOn = new Date(start).toISOString().slice(0, 10);
  return {
    title: `Concurso: ${input.contest}`.slice(0, 120),
    targetDate: input.examDate,
    weeks,
    plannedOn,
    missions,
    requiresUserConfirmation: true,
    allocation: subjects.map((s, i) => ({ subject: s.name, weeks: base[i] })),
  };
}
