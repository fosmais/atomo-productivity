/** Concierge "viagem completa": validates the model's trip and builds safe links. Pure (no I/O). */
export const TRIP_TRANSPORTS = ["aviao", "onibus", "carro"] as const;
export type TripTransport = (typeof TRIP_TRANSPORTS)[number];

export type RawTripItem = { time: string | null; title: string; place: string | null };
export type RawTrip = {
  destination: string; origin: string | null; startDate: string; endDate: string;
  travelers: number | null; transport: string | null;
  days: { date: string; title: string; items: RawTripItem[] }[];
  packing: string[];
};

export type TripItem = { time: string | null; title: string; place: string | null; mapsUrl: string | null };
export type TripDay = { date: string; title: string; items: TripItem[] };
export type TripLink = { kind: "transport" | "events" | "weather" | "hotel"; label: string; href: string };
export type Trip = {
  destination: string; origin: string | null; startDate: string; endDate: string; nights: number; travelers: number;
  transport: TripTransport | null; links: TripLink[]; days: TripDay[]; packing: string[];
};

const MAX_DAYS = 10;
const enc = encodeURIComponent;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
const txt = (v: unknown, max: number) => typeof v === "string" ? v.replace(/[\u0000-\u001f<>]/g, " ").replace(/\s+/g, " ").trim().slice(0, max) : "";
const dayMs = 86_400_000;
const toMs = (d: string) => Date.parse(`${d}T12:00:00-03:00`);
const br = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}`;

/** SP calendar date (YYYY-MM-DD) for a timestamp. */
export function spDate(ms: number) { return new Date(ms - 3 * 3_600_000).toISOString().slice(0, 10); }

export function buildTrip(raw: RawTrip | null | undefined, nowMs: number, userCity: string | null): Trip | null {
  if (!raw || typeof raw !== "object") return null;
  const destination = txt(raw.destination, 80);
  if (!destination || !DATE.test(raw.startDate ?? "") || !DATE.test(raw.endDate ?? "")) return null;
  const start = toMs(raw.startDate), end = toMs(raw.endDate);
  if (Number.isNaN(start) || Number.isNaN(end) || end < start) return null;
  if (raw.startDate < spDate(nowMs) || start > nowMs + 400 * dayMs) return null;
  const nights = Math.round((end - start) / dayMs);
  if (nights + 1 > MAX_DAYS) return null;

  const origin = txt(raw.origin, 80) || userCity || null;
  const travelers = Number.isInteger(raw.travelers) && raw.travelers! >= 1 && raw.travelers! <= 10 ? raw.travelers! : 1;
  const transport = (TRIP_TRANSPORTS as readonly string[]).includes(raw.transport ?? "") ? raw.transport as TripTransport : null;
  const range = raw.startDate === raw.endDate ? br(raw.startDate) : `${br(raw.startDate)} a ${br(raw.endDate)}`;

  const links: TripLink[] = [];
  if (transport === "aviao") links.push({ kind: "transport", label: "Ver voos", href: `https://www.google.com/travel/flights?q=${enc(`voos ${origin ? `de ${origin} ` : ""}para ${destination} ida ${raw.startDate} volta ${raw.endDate}`)}&hl=pt-BR` });
  else if (transport === "onibus") links.push({ kind: "transport", label: "Ver passagens de ônibus", href: `https://www.google.com/search?q=${enc(`passagem de ônibus ${origin ? `${origin} para ` : "para "}${destination} ${br(raw.startDate)}`)}` });
  else if (transport === "carro" && origin) links.push({ kind: "transport", label: "Rota de carro", href: `https://www.google.com/maps/dir/?api=1&origin=${enc(origin)}&destination=${enc(destination)}&travelmode=driving` });
  if (nights > 0) links.push({ kind: "hotel", label: `Hotéis (${nights} noite${nights > 1 ? "s" : ""})`, href: `https://www.booking.com/searchresults.pt-br.html?ss=${enc(destination)}&checkin=${raw.startDate}&checkout=${raw.endDate}&group_adults=${travelers}` });
  links.push({ kind: "events", label: "Eventos nas datas", href: `https://www.google.com/search?q=${enc(`eventos em ${destination} ${range}`)}` });
  links.push({ kind: "weather", label: "Previsão do tempo", href: `https://www.google.com/search?q=${enc(`previsão do tempo ${destination}`)}` });

  const seen = new Set<string>();
  const days: TripDay[] = (Array.isArray(raw.days) ? raw.days : [])
    .filter(d => d && DATE.test(d.date ?? "") && d.date >= raw.startDate && d.date <= raw.endDate && !seen.has(d.date) && seen.add(d.date))
    .sort((a, b) => a.date.localeCompare(b.date))
    .slice(0, MAX_DAYS)
    .map(d => ({
      date: d.date,
      title: txt(d.title, 80) || `Dia ${br(d.date)}`,
      items: (Array.isArray(d.items) ? d.items : []).slice(0, 6).map(it => {
        const title = txt(it?.title, 100);
        const place = txt(it?.place, 100) || null;
        return title ? { time: it?.time && TIME.test(it.time) ? it.time : null, title, place,
          mapsUrl: place ? `https://www.google.com/maps/search/?api=1&query=${enc(`${place}, ${destination}`)}` : null } : null;
      }).filter((x): x is TripItem => x !== null).sort((a, b) => (a.time ?? "99").localeCompare(b.time ?? "99")),
    }));

  const keys = new Set<string>();
  const packing = (Array.isArray(raw.packing) ? raw.packing : []).map(p => txt(p, 60))
    .filter(p => p && !keys.has(p.toLowerCase()) && keys.add(p.toLowerCase())).slice(0, 15);
  return { destination, origin, startDate: raw.startDate, endDate: raw.endDate, nights, travelers, transport, links, days, packing };
}

/** Calendar entries for the trip: one block for the whole trip + each timed activity (future only, max 20). */
export function tripCalendar(trip: Trip, nowMs: number) {
  const iso = (d: string, t: string) => new Date(`${d}T${t}:00-03:00`).toISOString();
  const out: { title: string; startsAt: string; endsAt: string; location: string | null }[] = [];
  const blockStart = iso(trip.startDate, "06:00");
  if (Date.parse(blockStart) > nowMs) out.push({ title: `✈️ Viagem: ${trip.destination}`.slice(0, 120), startsAt: blockStart, endsAt: iso(trip.endDate, "22:00"), location: trip.destination });
  for (const d of trip.days) for (const it of d.items) {
    if (!it.time || out.length >= 20) continue;
    const startsAt = iso(d.date, it.time);
    if (Date.parse(startsAt) <= nowMs) continue;
    out.push({ title: `${it.title} (${trip.destination})`.slice(0, 120), startsAt, endsAt: new Date(Date.parse(startsAt) + 90 * 60_000).toISOString(), location: it.place ? `${it.place}, ${trip.destination}` : trip.destination });
  }
  return out;
}
