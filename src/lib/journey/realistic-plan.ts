// "Plano Realista" (estratégia E5): compares the pace the user actually keeps
// with the pace the journey deadline demands, explains the gap and suggests a
// reachable deadline. Pure and read-only: nothing is changed without consent.

export type PaceMission = { status: string; completed_at: string | null };

export type PaceStatus = "done" | "no_deadline" | "overdue" | "insufficient_data" | "on_track" | "tight" | "unrealistic";

export type PaceAnalysis = {
  status: PaceStatus;
  remaining: number;
  completedTotal: number;
  completedInWindow: number;
  windowDays: number;
  observedPerWeek: number | null;
  requiredPerWeek: number | null;
  daysLeft: number | null;
  suggestedTargetDate: string | null;
  basis: "observed" | "default" | null;
  explanation: string;
};

export type PaceOptions = {
  now: Date;
  journeyCreatedAt: string;
  targetDate: string | null; // YYYY-MM-DD
  timeZone?: string;
  /** Pace assumed when there is not enough history (missions per week). */
  defaultPerWeek?: number;
  /** Extra margin applied to suggested deadlines. */
  safetyMargin?: number;
};

const DAY = 86_400_000;
const WINDOW_DAYS = 28;

function localDate(date: Date, timeZone: string): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(date);
}

function daysBetween(fromYmd: string, toYmd: string): number {
  return Math.round((Date.parse(toYmd + "T12:00:00Z") - Date.parse(fromYmd + "T12:00:00Z")) / DAY);
}

function addDays(ymd: string, days: number): string {
  return new Date(Date.parse(ymd + "T12:00:00Z") + days * DAY).toISOString().slice(0, 10);
}

const round1 = (n: number) => Math.round(n * 10) / 10;
const brDate = (ymd: string) => ymd.split("-").reverse().join("/");
const missions = (n: number) => `${n} ${n === 1 ? "missão" : "missões"}`;

export function analyzeJourneyPace(items: PaceMission[], options: PaceOptions): PaceAnalysis {
  const timeZone = options.timeZone ?? "America/Sao_Paulo";
  const defaultPerWeek = options.defaultPerWeek ?? 2;
  const margin = options.safetyMargin ?? 1.15;
  const now = options.now.getTime();
  const today = localDate(options.now, timeZone);

  const remaining = items.filter(m => m.status !== "completed").length;
  const completedTotal = items.length - remaining;
  const age = Math.max(1, Math.floor((now - Date.parse(options.journeyCreatedAt)) / DAY));
  const windowDays = Math.min(WINDOW_DAYS, age);
  const windowStart = now - windowDays * DAY;
  const completedInWindow = items.filter(m => m.status === "completed" && m.completed_at && Date.parse(m.completed_at) >= windowStart).length;
  const enoughData = windowDays >= 7 && completedInWindow >= 2;
  const observedPerWeek = enoughData ? round1(completedInWindow / (windowDays / 7)) : null;
  const daysLeft = options.targetDate ? daysBetween(today, options.targetDate) + 1 : null; // inclusive
  const requiredPerWeek = daysLeft && daysLeft > 0 && remaining > 0 ? round1(remaining / (daysLeft / 7)) : null;

  const suggest = (perWeek: number) => addDays(today, Math.max(7, Math.ceil((remaining / perWeek) * 7 * margin)));
  const base = { remaining, completedTotal, completedInWindow, windowDays, observedPerWeek, requiredPerWeek, daysLeft };

  if (remaining === 0)
    return { ...base, status: "done", suggestedTargetDate: null, basis: null, explanation: "Todas as missões foram concluídas. Hora de celebrar e escolher a próxima meta." };

  if (!options.targetDate) {
    const perWeek = observedPerWeek ?? defaultPerWeek;
    return { ...base, status: "no_deadline", suggestedTargetDate: suggest(perWeek), basis: observedPerWeek ? "observed" : "default",
      explanation: observedPerWeek
        ? `Sua jornada não tem prazo. No seu ritmo atual (${observedPerWeek} por semana), as ${missions(remaining)} restantes levariam até ${brDate(suggest(perWeek))}, já com uma folga.`
        : `Sua jornada não tem prazo. Com um ritmo confortável de ${defaultPerWeek} por semana, as ${missions(remaining)} restantes levariam até ${brDate(suggest(perWeek))}.` };
  }

  if (daysLeft !== null && daysLeft <= 0) {
    const perWeek = observedPerWeek ?? defaultPerWeek;
    return { ...base, status: "overdue", suggestedTargetDate: suggest(perWeek), basis: observedPerWeek ? "observed" : "default",
      explanation: `O prazo (${brDate(options.targetDate)}) já passou e restam ${missions(remaining)}. Um novo prazo possível é ${brDate(suggest(perWeek))}.` };
  }

  if (!observedPerWeek)
    return { ...base, status: "insufficient_data", suggestedTargetDate: null, basis: null,
      explanation: `Para manter o prazo, você precisa de cerca de ${requiredPerWeek} por semana. A MIKA precisa de pelo menos uma semana e 2 missões concluídas para medir o seu ritmo real.` };

  const ratio = observedPerWeek / (requiredPerWeek ?? observedPerWeek);
  if (ratio >= 1)
    return { ...base, status: "on_track", suggestedTargetDate: null, basis: "observed",
      explanation: `No seu ritmo (${observedPerWeek} por semana nos últimos ${windowDays} dias), você chega ao prazo. São necessárias cerca de ${requiredPerWeek} por semana.` };
  if (ratio >= 0.75)
    return { ...base, status: "tight", suggestedTargetDate: suggest(observedPerWeek), basis: "observed",
      explanation: `Está apertado: você fez ${observedPerWeek} por semana e o prazo pede ${requiredPerWeek}. Dá para chegar se acelerar um pouco, ou mover o prazo para ${brDate(suggest(observedPerWeek))}.` };
  return { ...base, status: "unrealistic", suggestedTargetDate: suggest(observedPerWeek), basis: "observed",
    explanation: `No ritmo atual (${observedPerWeek} por semana) o prazo de ${brDate(options.targetDate)} não fecha: ele pede ${requiredPerWeek} por semana. Um prazo realista é ${brDate(suggest(observedPerWeek))}.` };
}
