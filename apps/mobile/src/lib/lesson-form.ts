// Client-side mirror of POST /api/mika/lessons/sessions validation
// (backend: fix/mobile-auth-diagnostics-20261206 / fix/mika-professora-hml-20261203).
// The server remains authoritative; this only prevents obviously invalid requests.

export const LESSON_LEVELS = ["iniciante", "intermediário", "avançado"] as const;
export const LESSON_DURATIONS = [15, 20, 30, 45, 60] as const;

export type LessonLevel = (typeof LESSON_LEVELS)[number];
export type LessonDuration = (typeof LESSON_DURATIONS)[number];

export type LessonDraft = { topic: string; level: LessonLevel; durationMinutes: LessonDuration };

export type LessonPayload = { topic: string; level: string; durationMinutes: number };

export function validateLessonDraft(draft: LessonDraft): { ok: true; payload: LessonPayload } | { ok: false; error: string } {
  const topic = draft.topic.replace(/\s+/g, " ").trim();
  if (!topic) return { ok: false, error: "Informe o assunto da aula." };
  if (topic.length > 120) return { ok: false, error: "O assunto deve ter até 120 caracteres." };
  if (!LESSON_LEVELS.includes(draft.level)) return { ok: false, error: "Escolha um nível válido." };
  if (!LESSON_DURATIONS.includes(draft.durationMinutes)) return { ok: false, error: "Escolha uma duração válida." };
  return { ok: true, payload: { topic, level: draft.level, durationMinutes: draft.durationMinutes } };
}
