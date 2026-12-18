/** "Concierge do dia": pure helpers (no I/O). Estimates only; traffic-aware routing can replace travelMinutes later. */

export type PrepItem = string;
export type WeatherHour = { hour: number; rainProbability: number; temperature: number };

const DEFAULT_TRAVEL: Record<string, number> = { a_pe: 20, bicicleta: 25, transporte_publico: 50, carro: 35, uber: 35, "99": 35 };
/** Extra margin per mode: waiting for the ride, parking, finding the room. */
const MARGIN: Record<string, number> = { uber: 10, "99": 10, carro: 15, transporte_publico: 10, a_pe: 5, bicicleta: 5 };

/** Is this a physical place (not a video link or "online")? */
export function isPhysicalPlace(location: string | null | undefined): boolean {
  const v = (location ?? "").trim();
  if (v.length < 3) return false;
  return !/^https?:\/\//i.test(v) && !/\b(meet\.google|zoom\.us|teams\.microsoft|online|remoto|videochamada)\b/i.test(v);
}

/** Departure time = start − travel − margin. Travel comes from "Meus gostos" or a per-mode default. */
export function leaveBy(startIso: string, transport: string | undefined, travelMinutes: number | undefined) {
  const mode = transport ?? "carro";
  const travel = travelMinutes && travelMinutes >= 5 && travelMinutes <= 240 ? travelMinutes : DEFAULT_TRAVEL[mode] ?? 35;
  const margin = MARGIN[mode] ?? 10;
  return { leaveAtIso: new Date(new Date(startIso).getTime() - (travel + margin) * 60_000).toISOString(), travel, margin, estimated: !travelMinutes };
}

const RULES: { match: RegExp; items: PrepItem[] }[] = [
  { match: /\b(consulta|m[ée]dic|dentista|exame|cl[íi]nica|laborat[óo]rio|hospital|fisioterap)/i, items: ["Documento com foto", "Carteirinha do plano (se tiver)", "Pedidos e exames anteriores", "Chegar 15 min antes"] },
  { match: /\b(entrevista|processo seletivo|recrutador)/i, items: ["Currículo atualizado (impresso ou no celular)", "Pesquisar a empresa por 10 minutos", "2 perguntas para fazer no final", "Chegar 10 min antes"] },
  { match: /\b(voo|aeroporto|embarque|viagem)/i, items: ["Documento de identidade", "Cartão de embarque", "Carregador do celular", "Chegar 2 h antes (nacional) ou 3 h (internacional)"] },
  { match: /\b(prova|concurso|vestibular|enem)/i, items: ["Documento original com foto", "Caneta preta transparente", "Comprovante de inscrição", "Água e lanche leve"] },
  { match: /\b(reuni[ãa]o|apresenta[çc][ãa]o|cliente|pitch)/i, items: ["Pauta ou objetivo da reunião", "Notebook e carregador", "Material para mostrar, se houver"] },
  { match: /\b(academia|treino|corrida|pilates|crossfit|futebol|nata[çc][ãa]o)/i, items: ["Roupa e tênis", "Garrafa de água", "Toalha"] },
  { match: /\b(cart[óo]rio|banco|detran|poupatempo|inss|receita)/i, items: ["Documentos originais e cópias", "Comprovante de residência", "Agendamento impresso ou no celular"] },
];

/** Checklist for an appointment, by keywords in title/notes. Empty when nothing matches. */
export function prepChecklist(title: string, notes?: string | null): PrepItem[] {
  const text = `${title} ${notes ?? ""}`;
  return RULES.find(r => r.match.test(text))?.items ?? [];
}

/**
 * Short, practical weather advice for what is still ahead: from `fromHour` (the current hour in São Paulo,
 * never earlier than 7h) until 22h. `when: "amanha"` describes tomorrow's waking hours instead.
 */
export function weatherAdvice(hours: WeatherHour[], fromHour = 7, when: "hoje" | "amanha" = "hoje"): string[] {
  const start = Math.max(7, Math.min(23, Math.floor(fromHour)));
  const day = hours.filter(h => h.hour >= start && h.hour <= 22);
  if (!day.length) return [];
  const pre = when === "amanha" ? "Amanhã: " : "";
  const out: string[] = [];
  const rain = day.find(h => h.rainProbability >= 50);
  if (rain) out.push(rain.hour <= start && when === "hoje" ? "☔ Chuva provável agora: leve guarda-chuva." : `☔ ${pre}chuva provável por volta das ${rain.hour}h: leve guarda-chuva.`.replace("☔ chuva", "☔ Chuva"));
  const max = Math.max(...day.map(h => h.temperature));
  const min = Math.min(...day.map(h => h.temperature));
  if (max >= 30) out.push(`☀️ ${pre}máxima de ${Math.round(max)}°: leve água e protetor solar.`.replace("☀️ máxima", "☀️ Máxima"));
  if (min <= 15) out.push(`🧥 ${pre}mínima de ${Math.round(min)}°: leve um casaco.`.replace("🧥 mínima", "🧥 Mínima"));
  if (!out.length) out.push(when === "amanha" ? `🌤️ Amanhã: entre ${Math.round(min)}° e ${Math.round(max)}°, sem chuva prevista.` : `🌤️ Entre ${Math.round(min)}° e ${Math.round(max)}°, sem chuva prevista até a noite.`);
  return out;
}
