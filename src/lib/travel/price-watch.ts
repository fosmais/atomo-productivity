// Preço-alvo da viagem: the person logs prices they saw; no flight API is queried.

export type PriceCheck = { price_cents: number; seen_at: string };

export function priceSummary(targetCents: number, checks: PriceCheck[]) {
  const sorted = [...checks].sort((a, b) => Date.parse(b.seen_at) - Date.parse(a.seen_at));
  const last = sorted[0]?.price_cents ?? null;
  const previous = sorted[1]?.price_cents ?? null;
  const lowest = sorted.length ? Math.min(...sorted.map(c => c.price_cents)) : null;
  return {
    last, lowest,
    trend: last !== null && previous !== null ? (last < previous ? "down" : last > previous ? "up" : "same") : null as null | "down" | "up" | "same",
    belowTarget: last !== null && last <= targetCents,
    gap: last !== null ? last - targetCents : null,
  };
}

/** Google Flights search in Portuguese, prefilled; the person checks the price there. */
export function flightsUrl(origin: string, destination: string, travelMonth?: string | null) {
  const month = travelMonth && /^\d{4}-\d{2}$/.test(travelMonth)
    ? ` em ${new Date(`${travelMonth}-15T12:00:00Z`).toLocaleDateString("pt-BR", { month: "long", year: "numeric", timeZone: "UTC" })}` : "";
  return `https://www.google.com/travel/flights?hl=pt-BR&curr=BRL&q=${encodeURIComponent(`Voos de ${origin} para ${destination}${month}`)}`;
}
