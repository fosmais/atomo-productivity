// "Trilha de aulas": a series of MIKA Professora lessons on fixed days, with the
// level rising from one stage to the next. Pure functions (tested in node).

export const LEVELS = ["iniciante", "intermediário", "avançado"] as const;
export type Level = (typeof LEVELS)[number];
export type Frequency = "daily" | "twice-weekly" | "weekly";

const norm = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

export function levelFrom(text: string): Level | null {
  const t = norm(text);
  if (/avancad/.test(t)) return "avançado";
  if (/intermediari/.test(t)) return "intermediário";
  if (/inician|basic|do zero/.test(t)) return "iniciante";
  return null;
}

/**
 * Does the student ask for recurring / scheduled lessons?
 * Returns the levels and frequency it can read, so the planner opens pre-filled.
 */
export function parseSeriesRequest(message: string): { wanted: boolean; from?: Level; to?: Level; frequency?: Frequency } {
  const t = norm(message);
  const wanted = /aulas? (periodicas?|recorrentes?|semanais|diarias)|trilha de aulas|serie de aulas|cronograma de aulas|(crie|criar|monte|montar|agende|agendar|marque|marcar|programe|programar) (umas? |as |mais |varias |algumas )?(\d+ )?aulas|aulas? (toda|todo|todas|todos) (semana|dia|segunda|terca|quarta|quinta|sexta|sabado|domingo)|(toda|todo) (semana|dia) (uma )?aula/.test(t);
  if (!wanted) return { wanted: false };
  const range = t.match(/d[oa] (inician\w*|basic\w*|intermediari\w*|avancad\w*) (ao|a|ate o|ate) (inician\w*|basic\w*|intermediari\w*|avancad\w*)/);
  const from = range ? levelFrom(range[1]) ?? undefined : levelFrom(t) ?? undefined;
  const to = range ? levelFrom(range[3]) ?? undefined : undefined;
  const frequency: Frequency | undefined = /\btodo dia\b|\bdiari/.test(t) ? "daily" : /2x|duas vezes/.test(t) ? "twice-weekly" : /semana|semanal/.test(t) ? "weekly" : undefined;
  return { wanted, from, to, frequency };
}

/** Level of lesson i (0-based) of n, rising evenly from `from` to `to`. */
export function levelAt(i: number, n: number, from: Level, to: Level): Level {
  const a = LEVELS.indexOf(from), b = LEVELS.indexOf(to);
  if (n <= 1 || a === b) return from;
  const lo = Math.min(a, b), hi = Math.max(a, b);
  const step = lo + Math.floor((i * (hi - lo + 1)) / n);
  return LEVELS[a <= b ? Math.min(hi, step) : Math.max(lo, hi - (step - lo))];
}

export type SeriesItem = { topic: string; level: Level; scheduledAt: string };

const DAY = 86_400_000;

/** Dates for n lessons from `start` (twice-weekly = every 3 then 4 days, like Tue/Fri). */
export function seriesDates(startIso: string, n: number, frequency: Frequency): string[] {
  const start = Date.parse(startIso);
  const out: string[] = [];
  let t = start;
  for (let i = 0; i < n; i++) {
    out.push(new Date(t).toISOString());
    t += frequency === "daily" ? DAY : frequency === "weekly" ? 7 * DAY : (i % 2 === 0 ? 3 : 4) * DAY;
  }
  return out;
}

export function buildSeries(input: { topic: string; from: Level; to: Level; count: number; startIso: string; frequency: Frequency; nowMs?: number }): SeriesItem[] {
  const topic = input.topic.trim().replace(/\s+/g, " ");
  const n = Math.max(2, Math.min(12, Math.floor(input.count)));
  if (!topic) throw new Error("Escolha o assunto da trilha.");
  const now = input.nowMs ?? Date.now();
  if (!Number.isFinite(Date.parse(input.startIso)) || Date.parse(input.startIso) < now + 60_000) throw new Error("Escolha uma data de início no futuro.");
  const dates = seriesDates(input.startIso, n, input.frequency);
  if (Date.parse(dates[dates.length - 1]) > now + 366 * DAY) throw new Error("A trilha precisa terminar em até um ano.");
  const label = (i: number) => ` · Aula ${i + 1}/${n}`;
  return dates.map((scheduledAt, i) => ({
    topic: topic.slice(0, 120 - label(i).length) + label(i),
    level: levelAt(i, n, input.from, input.to),
    scheduledAt,
  }));
}
