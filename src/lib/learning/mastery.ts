/** Mastery per subject from what MYRYRA already records: lessons taken + spaced reviews completed (1, 3 and 7 days). Pure. */
export type LessonRow = { id: string; topic: string; level: string; created_at: string };
export type ReviewRow = { session_id: string; stage: number; completed_at: string | null };
export type Subject = {
  topic: string; mastery: number; lessons: number; reviewsDone: number;
  suggestedLevel: "iniciante" | "intermediário" | "avançado"; nextStep: string; lastAt: string;
};

const REVIEW_POINTS: Record<number, number> = { 1: 15, 2: 20, 3: 25 };

/** "Juros Compostos " and "juros compostos" are the same subject. */
export function subjectKey(topic: string) {
  return topic.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9 ]/g, " ").replace(/\s+/g, " ").trim().slice(0, 60);
}

export function levelFor(mastery: number): Subject["suggestedLevel"] {
  return mastery >= 75 ? "avançado" : mastery >= 35 ? "intermediário" : "iniciante";
}

export function computeSubjects(lessons: LessonRow[], reviews: ReviewRow[], limit = 6): Subject[] {
  const bySession = new Map<string, ReviewRow[]>();
  for (const r of reviews) if (r.completed_at) bySession.set(r.session_id, [...(bySession.get(r.session_id) ?? []), r]);
  const groups = new Map<string, { topic: string; lessons: LessonRow[] }>();
  for (const l of lessons) {
    const key = subjectKey(l.topic);
    if (!key) continue;
    const g = groups.get(key) ?? { topic: l.topic.trim().slice(0, 80), lessons: [] };
    g.lessons.push(l);
    groups.set(key, g);
  }
  return [...groups.values()].map(g => {
    const done = g.lessons.flatMap(l => bySession.get(l.id) ?? []);
    const bestStage = done.reduce((m, r) => Math.max(m, r.stage), 0);
    // Each review stage counts once per subject (doing stage 1 twice does not double the score).
    const reviewPoints = [1, 2, 3].filter(s => done.some(r => r.stage === s)).reduce((sum, s) => sum + REVIEW_POINTS[s], 0);
    const mastery = Math.min(100, 20 * Math.min(g.lessons.length, 2) + reviewPoints);
    const lastAt = [...g.lessons.map(l => l.created_at), ...done.map(r => r.completed_at ?? "")].sort().at(-1) ?? "";
    const nextStep = mastery >= 100 ? "Dominado! Que tal um nível acima?"
      : bestStage < 3 && done.length < 3 ? `Faça a revisão ${bestStage + 1} quando ela aparecer`
      : g.lessons.length < 2 ? "Uma nova aula vai aprofundar" : "Continue revisando";
    return { topic: g.topic, mastery, lessons: g.lessons.length, reviewsDone: done.length, suggestedLevel: levelFor(mastery), nextStep, lastAt };
  }).sort((a, b) => b.lastAt.localeCompare(a.lastAt)).slice(0, limit);
}
