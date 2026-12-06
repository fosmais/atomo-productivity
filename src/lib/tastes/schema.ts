/** "Meus gostos" — validated shape. Free text is short and stripped; nothing sensitive is requested. */
export const TRANSPORTS = ["uber", "99", "transporte_publico", "carro", "a_pe", "bicicleta"] as const;
export const BUDGETS = ["economico", "moderado", "premium"] as const;
export type Favorite = { name: string; kind: "restaurante" | "hotel" | "outro"; address?: string };
export type Tastes = {
  likes?: string[];          // comidas/experiências de que gosta
  avoid?: string[];          // o que prefere evitar (sem dados de saúde)
  transport?: (typeof TRANSPORTS)[number];
  budget?: (typeof BUDGETS)[number];
  homeAddress?: string;
  workAddress?: string;
  favorites?: Favorite[];
  city?: string;            // só a cidade, para a previsão do tempo
  travelMinutes?: number;   // tempo médio até os compromissos (estimativa de saída)
};

const clean = (v: unknown, max: number) => typeof v === "string" ? v.replace(/[\u0000-\u001f<>]/g, " ").replace(/\s+/g, " ").trim().slice(0, max) : "";
const list = (v: unknown, maxItems: number, maxLen: number) =>
  Array.isArray(v) ? [...new Set(v.map(x => clean(x, maxLen)).filter(Boolean))].slice(0, maxItems) : [];

export function validateTastes(input: unknown): Tastes {
  if (!input || typeof input !== "object" || Array.isArray(input)) throw new Error("Dados inválidos.");
  const o = input as Record<string, unknown>;
  const out: Tastes = {};
  const likes = list(o.likes, 15, 40); if (likes.length) out.likes = likes;
  const avoid = list(o.avoid, 15, 40); if (avoid.length) out.avoid = avoid;
  if (typeof o.transport === "string" && (TRANSPORTS as readonly string[]).includes(o.transport)) out.transport = o.transport as Tastes["transport"];
  if (typeof o.budget === "string" && (BUDGETS as readonly string[]).includes(o.budget)) out.budget = o.budget as Tastes["budget"];
  const home = clean(o.homeAddress, 160); if (home) out.homeAddress = home;
  const work = clean(o.workAddress, 160); if (work) out.workAddress = work;
  const city = clean(o.city, 60); if (city) out.city = city;
  const travel = typeof o.travelMinutes === "number" ? Math.round(o.travelMinutes) : NaN;
  if (Number.isFinite(travel) && travel >= 5 && travel <= 240) out.travelMinutes = travel;
  if (Array.isArray(o.favorites)) {
    const favs = o.favorites.slice(0, 20).map(f => {
      const r = (f && typeof f === "object" ? f : {}) as Record<string, unknown>;
      const name = clean(r.name, 80);
      const kind = r.kind === "restaurante" || r.kind === "hotel" ? r.kind : "outro";
      const address = clean(r.address, 160);
      return name ? { name, kind, ...(address ? { address } : {}) } as Favorite : null;
    }).filter((f): f is Favorite => f !== null);
    if (favs.length) out.favorites = favs;
  }
  return out;
}

const TRANSPORT_LABEL: Record<string, string> = { uber: "Uber", "99": "99", transporte_publico: "transporte público", carro: "carro próprio", a_pe: "a pé", bicicleta: "bicicleta" };
const BUDGET_LABEL: Record<string, string> = { economico: "econômico", moderado: "moderado", premium: "premium" };

/** Short summary for the MIKA prompt. Addresses are NOT sent to the model. */
export function tastesForPrompt(t: Tastes): string {
  const parts: string[] = [];
  if (t.likes?.length) parts.push("gosta de: " + t.likes.join(", "));
  if (t.avoid?.length) parts.push("prefere evitar: " + t.avoid.join(", "));
  if (t.transport) parts.push("transporte preferido: " + TRANSPORT_LABEL[t.transport]);
  if (t.budget) parts.push("faixa de orçamento: " + BUDGET_LABEL[t.budget]);
  if (t.favorites?.length) parts.push("favoritos: " + t.favorites.map(f => `${f.name} (${f.kind})`).join(", "));
  return parts.join("; ");
}
