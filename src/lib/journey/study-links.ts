import { stepTitle } from "./step-title";

/** Goals about learning something or passing a test get study material on every mission. */
export function isStudyGoal(goal: string): boolean {
  const g = goal.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  return /\b(certifica\w*|prova|exame|concurso|vestibular|enem|oab|estud\w*|aprend\w*|curso|faculdade|mba|idioma|ingles|espanhol|italiano|frances|alemao|programa(r|cao)|passar (em|no|na)|learn\w*|study\w*|exam|certification)\b/.test(g);
}

/** "Quero tirar a certificação EX200 da Red Hat" → "certificação EX200 da Red Hat". */
export function studySubject(goal: string): string {
  return goal.trim().replace(/^(eu\s+)?(quero|preciso|vou|gostaria de|meu sonho é)\s+/i, "")
    .replace(/^(tirar|obter|conseguir|fazer|passar (em|no|na)|estudar( para)?|aprender( a)?)\s+/i, "").replace(/^(a|o|as|os|um|uma)\s+/i, "").trim() || goal.trim();
}

export type StudyLink = { label: string; icon: string; href: string; external: boolean };

/**
 * Material for one mission. Searches built here, never links written by the AI: a model can invent an
 * address, a search always opens and shows today's videos and official pages.
 */
export function studyLinks(goal: string, missionTitle: string): StudyLink[] {
  const step = stepTitle(missionTitle);
  const topic = (step.includes(":") ? step.slice(0, step.indexOf(":")) : step).trim().slice(0, 80);
  const subject = studySubject(goal).slice(0, 60);
  const q = encodeURIComponent;
  return [
    { label: "Aula com a MIKA", icon: "🎓", href: `/mika-professora?topic=${q(`${topic} (${subject})`.slice(0, 120))}`, external: false },
    { label: "Vídeos", icon: "▶️", href: `https://www.youtube.com/results?search_query=${q(`${subject} ${topic}`)}`, external: true },
    { label: "Para ler", icon: "📄", href: `https://www.google.com/search?q=${q(`${subject} ${topic} documentação oficial`)}`, external: true },
  ];
}
