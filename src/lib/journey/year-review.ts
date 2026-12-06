// MYRYRA Retrospectiva — "Seu ano provado". Pure computation over the owner's own rows.
export type ReviewInput = {
  year: number;
  timeZone?: string;
  journeys: { id: string; title: string; created_at: string }[];
  missions: { id: string; journey_id: string; status: string; completed_at: string | null }[];
  learning: { mission_id: string; assessment_passed: boolean | null; assessed_at: string | null }[];
  ledger: { amount: number | null; created_at: string }[];
  certificates: { issued_at: string; revoked_at: string | null }[];
  buddies: { accepted_at: string | null }[];
  lessons: { created_at: string }[];
};

export type YearReview = {
  year: number;
  journeysStarted: number;
  missionsCompleted: number;
  missionsVerified: number;
  myraEarned: number;
  lessons: number;
  certificates: number;
  buddies: number;
  bestMonth: { month: number; label: string; completed: number } | null;
  longestWeekStreak: number;
  topJourney: { title: string; completed: number } | null;
  persona: { title: string; line: string };
  isEmpty: boolean;
};

const MONTHS = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];

function localParts(iso: string, timeZone: string) {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(new Date(iso));
  const get = (t: string) => Number(parts.find(p => p.type === t)?.value);
  return { year: get("year"), month: get("month"), day: get("day") };
}

/** ISO-like week index (days since epoch / 7, aligned to Monday) in the user's zone. */
function weekIndex(iso: string, timeZone: string) {
  const { year, month, day } = localParts(iso, timeZone);
  const days = Math.floor(Date.UTC(year, month - 1, day) / 86_400_000);
  return Math.floor((days + 3) / 7); // 1970-01-01 was a Thursday; +3 aligns weeks to Monday
}

export function computeYearReview(input: ReviewInput): YearReview {
  const tz = input.timeZone ?? "America/Sao_Paulo";
  const inYear = (iso: string | null | undefined) => !!iso && localParts(iso, tz).year === input.year;

  const completed = input.missions.filter(m => m.status === "completed" && inYear(m.completed_at));
  const completedIds = new Set(completed.map(m => m.id));
  const verified = new Set(input.learning.filter(l => l.assessment_passed === true && inYear(l.assessed_at) && completedIds.has(l.mission_id)).map(l => l.mission_id));

  const perMonth = new Array(12).fill(0) as number[];
  const weeks = new Set<number>();
  for (const m of completed) {
    perMonth[localParts(m.completed_at!, tz).month - 1] += 1;
    weeks.add(weekIndex(m.completed_at!, tz));
  }
  const bestIdx = perMonth.reduce((best, n, i) => (n > perMonth[best] ? i : best), 0);
  const sortedWeeks = [...weeks].sort((a, b) => a - b);
  let longest = 0, run = 0;
  sortedWeeks.forEach((w, i) => { run = i > 0 && w === sortedWeeks[i - 1] + 1 ? run + 1 : 1; longest = Math.max(longest, run); });

  const byJourney = new Map<string, number>();
  for (const m of completed) byJourney.set(m.journey_id, (byJourney.get(m.journey_id) ?? 0) + 1);
  let top: YearReview["topJourney"] = null;
  for (const [id, n] of byJourney) {
    const title = input.journeys.find(j => j.id === id)?.title;
    if (title && (!top || n > top.completed)) top = { title, completed: n };
  }

  const review: Omit<YearReview, "persona"> = {
    year: input.year,
    journeysStarted: input.journeys.filter(j => inYear(j.created_at)).length,
    missionsCompleted: completed.length,
    missionsVerified: verified.size,
    myraEarned: input.ledger.filter(l => inYear(l.created_at)).reduce((s, l) => s + (l.amount ?? 0), 0),
    lessons: input.lessons.filter(l => inYear(l.created_at)).length,
    certificates: input.certificates.filter(c => inYear(c.issued_at)).length,
    buddies: input.buddies.filter(b => inYear(b.accepted_at)).length,
    bestMonth: completed.length ? { month: bestIdx + 1, label: MONTHS[bestIdx], completed: perMonth[bestIdx] } : null,
    longestWeekStreak: longest,
    topJourney: top,
    isEmpty: completed.length === 0 && input.journeys.filter(j => inYear(j.created_at)).length === 0,
  };
  return { ...review, persona: personaFor(review) };
}

function personaFor(r: Omit<YearReview, "persona">): YearReview["persona"] {
  if (r.isEmpty) return { title: "Página em branco", line: "O melhor capítulo começa agora. Qual meta vai abrir o seu próximo ano?" };
  if (r.missionsVerified >= 10) return { title: "Prova viva", line: "Você não só fez: você provou. Cada missão verificada é evolução de verdade." };
  if (r.longestWeekStreak >= 4) return { title: "Constância de aço", line: `Foram ${r.longestWeekStreak} semanas seguidas avançando. Constância vence talento.` };
  if (r.buddies > 0) return { title: "Força em dupla", line: "Você chamou alguém para caminhar junto. Metas compartilhadas vão mais longe." };
  if (r.journeysStarted >= 3) return { title: "Explorador de sonhos", line: "Você abriu várias frentes. Hora de escolher a que vai até o fim." };
  return { title: "Primeiros passos reais", line: "Cada missão concluída conta. O próximo ano começa com essa base." };
}
