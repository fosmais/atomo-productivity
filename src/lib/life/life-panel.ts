// Roteiro 6/7 — "Painel da vida": progress of every active journey, Life Cost (what a paused or
// slow dream costs in time) and Life Balance (which areas of life have a dream moving).
// Pure functions: no AI, no I/O. The API feeds them the journeys and their missions.

export type AreaId = "dinheiro" | "saude" | "estudo" | "lazer" | "pessoas";

export const AREAS: { id: AreaId; label: string; emoji: string; suggestion: { label: string; href: string } }[] = [
  { id: "dinheiro", label: "Dinheiro", emoji: "💰", suggestion: { label: "Montar minha reserva de emergência", href: "/journey?goal=Montar%20minha%20reserva%20de%20emerg%C3%AAncia#journey-create" } },
  { id: "saude", label: "Saúde", emoji: "💪", suggestion: { label: "Ficar em forma", href: "/journey?dream=forma" } },
  { id: "estudo", label: "Estudo e trabalho", emoji: "🎓", suggestion: { label: "Aprender algo novo em 30 dias", href: "/journey?goal=Aprender%20algo%20novo%20em%2030%20dias#journey-create" } },
  { id: "lazer", label: "Viagens e lazer", emoji: "✈️", suggestion: { label: "Viajar pelo Brasil", href: "/journey?dream=viajar-brasil" } },
  { id: "pessoas", label: "Pessoas e propósito", emoji: "💜", suggestion: { label: "Mais tempo com quem eu amo", href: "/journey?goal=Passar%20mais%20tempo%20de%20qualidade%20com%20quem%20eu%20amo#journey-create" } },
];

// Order matters: the first area whose words appear in the title wins. A word is matched at the
// start of a word ("emagrec" → "emagrecer"); a trailing "$" means the whole word only ("ia$").
const WORDS: [AreaId, string[]][] = [
  ["saude", ["forma", "saude", "emagrec", "academia", "corrida", "correr", "maratona", "treino", "treinar", "dieta", "dormir", "sono", "meditar", "peso", "caminhada", "caminhar", "yoga", "nadar", "musculacao"]],
  ["lazer", ["viajar", "viagem", "ferias", "conhecer", "intercambio", "musica", "piano", "violao", "guitarra", "cantar", "desenhar", "pintar", "hobby", "ler$", "livro", "fotografia", "cozinhar"]],
  ["pessoas", ["familia", "filho", "filha", "casamento", "casar", "amigo", "ong$", "voluntar", "comunidade", "proposito", "ajudar", "relacionamento", "namor", "pais$", "mae$", "pai$", "maes$"]],
  ["dinheiro", ["dinheiro", "guardar", "poupar", "reserva", "divida", "casa$", "casa propria", "apartamento", "imovel", "carro", "moto", "investir", "financ", "renda", "economizar", "quitar", "aposentar"]],
  ["estudo", ["faculdade", "concurso", "curso", "estudar", "aprender", "ingles", "espanhol", "idioma", "carreira", "emprego", "promocao", "certifica", "mba$", "ia$", "programar", "negocio", "empresa", "mei$", "empreend", "prova", "enem", "mestrado", "trabalho"]],
];

const norm = (s: string) => ` ${s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim()} `;

/** Area of a journey from its title; null when nothing matches (it still counts in progress). */
export function classifyJourney(title: string): AreaId | null {
  const t = norm(title);
  for (const [area, words] of WORDS) if (words.some(w => t.includes(w.endsWith("$") ? ` ${w.slice(0, -1)} ` : ` ${w}`))) return area;
  return null;
}

const DAY = 86_400_000;
const parseDay = (d: string) => Date.UTC(Number(d.slice(0, 4)), Number(d.slice(5, 7)) - 1, Number(d.slice(8, 10)));
export const brDate = (d: string) => d.slice(0, 10).split("-").reverse().join("/");

export type LifeCost =
  | { kind: "idle"; days: number }        // no step for 7+ days: each paused week pushes the arrival ~1 week
  | { kind: "late"; weeks: number; arrival: string } // current pace arrives after the target
  | { kind: "ok" };

/**
 * Life Cost of one journey. `idle` = days since the last completed mission (or since it was created).
 * `projected` = arrival at the current pace (YYYY-MM-DD) and `target` = the person's deadline.
 */
export function lifeCost(input: { idle: number; projected: string | null; target: string | null }): LifeCost {
  if (input.idle >= 7) return { kind: "idle", days: input.idle };
  if (input.projected && input.target && /^\d{4}-\d{2}-\d{2}/.test(input.projected) && /^\d{4}-\d{2}-\d{2}/.test(input.target)) {
    const weeks = Math.ceil((parseDay(input.projected) - parseDay(input.target)) / (7 * DAY));
    if (weeks >= 1) return { kind: "late", weeks, arrival: input.projected.slice(0, 10) };
  }
  return { kind: "ok" };
}

export function lifeCostText(c: LifeCost): string | null {
  if (c.kind === "idle") {
    const weeks = Math.max(1, Math.floor(c.days / 7));
    return `Parada há ${c.days} dias: a chegada já ficou cerca de ${weeks} ${weeks === 1 ? "semana" : "semanas"} mais longe. Um passo hoje volta a contar.`;
  }
  if (c.kind === "late") return `No ritmo atual, chega em ${brDate(c.arrival)}: ${c.weeks} ${c.weeks === 1 ? "semana" : "semanas"} depois da sua meta.`;
  return null;
}

export type BalanceArea = { id: AreaId; label: string; emoji: string; journeys: number; steps30: number; suggestion: { label: string; href: string } };

/** Life Balance: active journeys and steps in the last 30 days per area. */
export function lifeBalance(items: { area: AreaId | null; steps30: number }[]): { areas: BalanceArea[]; covered: number; neglected: BalanceArea | null } {
  const areas = AREAS.map(a => {
    const mine = items.filter(i => i.area === a.id);
    return { ...a, journeys: mine.length, steps30: mine.reduce((n, i) => n + i.steps30, 0) };
  });
  const covered = areas.filter(a => a.journeys > 0).length;
  // Suggest the first area with no dream at all (health first in the list order after money).
  const neglected = covered > 0 ? areas.find(a => a.journeys === 0) ?? null : null;
  return { areas, covered, neglected };
}

export function idleDaysSince(lastIso: string | null, createdIso: string, nowMs: number): number {
  const from = Date.parse(lastIso ?? createdIso);
  return Number.isFinite(from) ? Math.max(0, Math.floor((nowMs - from) / DAY)) : 0;
}
