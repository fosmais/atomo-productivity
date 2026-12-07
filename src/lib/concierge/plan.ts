/** Concierge v2: turns the model's structured plan into safe, ready-to-tap actions. Pure (no I/O). */
import type { Tastes } from "@/lib/tastes/schema";
import { buildTrip, type RawTrip, type Trip } from "@/lib/concierge/trip";

export const ACTION_KINDS = ["restaurants", "hotel", "route", "uber", "whatsapp", "calendar", "search"] as const;
export type ActionKind = (typeof ACTION_KINDS)[number];

/** Raw action as returned by the model (every field present, null when unused). */
export type RawAction = {
  kind: string; label: string;
  query: string | null; area: string | null; destination: string | null; message: string | null;
  city: string | null; checkIn: string | null; checkOut: string | null; guests: number | null;
  eventTitle: string | null; eventDate: string | null; eventTime: string | null; durationMinutes: number | null;
};
export type RawPlan = { summary: string; steps: string[]; actions: RawAction[]; trip?: RawTrip | null };

export type PlaceCard = {
  name: string; address: string | null; rating: number | null; ratings: number | null;
  openNow: boolean | null; price: 1 | 2 | 3 | 4 | null; mapsUrl: string; phone: string | null; website: string | null; uberUrl: string;
  distanceKm: number | null;
};
export type PlanAction =
  | { kind: Exclude<ActionKind, "calendar">; label: string; href: string; search?: { query: string; kind: "restaurant" | "lodging"; city: string | null }; places?: PlaceCard[] }
  | { kind: "calendar"; label: string; event: { title: string; startsAt: string; endsAt: string; location: string | null } };
export type Plan = { summary: string; steps: string[]; actions: PlanAction[]; trip: Trip | null };

const enc = encodeURIComponent;
const txt = (v: unknown, max: number) => typeof v === "string" ? v.replace(/[\u0000-\u001f<>]/g, " ").replace(/\s+/g, " ").trim().slice(0, max) : "";
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

/** Device location rounded to ~100 m, used only to build the person's own links (never sent to the model). */
export type Here = { lat: number; lng: number } | null;
const coords = (h: NonNullable<Here>) => `${h.lat.toFixed(3)},${h.lng.toFixed(3)}`;

/** "@casa" / "@trabalho" / "@aqui" are replaced by the person's own data (never sent to the model). */
export function resolvePlace(value: string, tastes: Tastes, here: Here = null): string {
  const v = value.trim();
  const near = here ? coords(here) : "";
  if (/^@aqui$/i.test(v)) return near || tastes.city || "";
  if (/^@casa$/i.test(v)) return tastes.homeAddress ?? (near || tastes.city || "");
  if (/^@trabalho$/i.test(v)) return tastes.workAddress ?? (near || tastes.city || "");
  return v.replace(/@casa/gi, tastes.homeAddress ?? "casa").replace(/@trabalho/gi, tastes.workAddress ?? "trabalho").replace(/@aqui/gi, near || tastes.city || "");
}
const isCoords = (s: string) => /^-?\d{1,2}\.\d{3},-?\d{1,3}\.\d{3}$/.test(s);

function travelMode(t: Tastes["transport"]) {
  return t === "a_pe" ? "walking" : t === "bicicleta" ? "bicycling" : t === "transporte_publico" ? "transit" : "driving";
}

/** São Paulo local date+time → ISO (UTC-03:00, no DST in Brazil since 2019). */
function spIso(date: string, time: string) { return new Date(`${date}T${time}:00-03:00`).toISOString(); }

export function buildPlan(raw: RawPlan, tastes: Tastes, nowMs: number, here: Here = null): Plan {
  const summary = txt(raw.summary, 400) || "Aqui está o que preparei para você.";
  const steps = (Array.isArray(raw.steps) ? raw.steps : []).map(s => txt(s, 160)).filter(Boolean).slice(0, 5);
  const actions: PlanAction[] = [];
  for (const a of (Array.isArray(raw.actions) ? raw.actions : []).slice(0, 6)) {
    if (!a || !(ACTION_KINDS as readonly string[]).includes(a.kind)) continue;
    const label = txt(a.label, 60);
    if (!label) continue;
    if (a.kind === "restaurants") {
      const query = txt(a.query, 60) || "restaurantes";
      const area = resolvePlace(txt(a.area, 120) || (here ? "@aqui" : tastes.city || ""), tastes, here);
      if (!area) continue;
      actions.push({ kind: "restaurants", label, href: isCoords(area)
        ? `https://www.google.com/maps/search/${enc(query)}/@${area},15z`
        : `https://www.google.com/maps/search/?api=1&query=${enc(`${query} perto de ${area}`)}`,
        // Places search terms: never the saved home/work address (device position or city only).
        search: { query, kind: "restaurant", city: /@(casa|trabalho)/i.test(txt(a.area, 120)) || !txt(a.area, 120) || /^@aqui$/i.test(txt(a.area, 120)) ? tastes.city ?? null : txt(a.area, 80) } });
    } else if (a.kind === "hotel") {
      const city = txt(a.city, 80);
      if (!city) continue;
      const ci = a.checkIn && DATE.test(a.checkIn) ? a.checkIn : "";
      const co = a.checkOut && DATE.test(a.checkOut) && (!ci || a.checkOut > ci) ? a.checkOut : "";
      const guests = Number.isInteger(a.guests) && a.guests! >= 1 && a.guests! <= 10 ? a.guests! : 2;
      actions.push({ kind: "hotel", label, href: `https://www.booking.com/searchresults.pt-br.html?ss=${enc(city)}${ci ? `&checkin=${ci}` : ""}${co ? `&checkout=${co}` : ""}&group_adults=${guests}`,
        search: { query: "hotel", kind: "lodging", city } });
    } else if (a.kind === "route" || a.kind === "uber") {
      const dest = resolvePlace(txt(a.destination, 160), tastes, here);
      if (!dest) continue;
      actions.push(a.kind === "uber"
        ? { kind: "uber", label, href: `https://m.uber.com/ul/?action=setPickup&pickup=my_location&dropoff[formatted_address]=${enc(dest)}` }
        : { kind: "route", label, href: `https://www.google.com/maps/dir/?api=1&destination=${enc(dest)}&travelmode=${travelMode(tastes.transport)}` });
    } else if (a.kind === "whatsapp") {
      const message = txt(a.message, 500);
      if (!message) continue;
      actions.push({ kind: "whatsapp", label, href: `https://wa.me/?text=${enc(message)}` });
    } else if (a.kind === "search") {
      const query = txt(a.query, 120);
      if (!query) continue;
      actions.push({ kind: "search", label, href: `https://www.google.com/search?q=${enc(query)}` });
    } else if (a.kind === "calendar") {
      const title = txt(a.eventTitle, 120);
      if (!title || !a.eventDate || !DATE.test(a.eventDate) || !a.eventTime || !TIME.test(a.eventTime)) continue;
      const startsAt = spIso(a.eventDate, a.eventTime);
      const start = new Date(startsAt).getTime();
      if (Number.isNaN(start) || start < nowMs - 60_000 || start > nowMs + 400 * 86_400_000) continue;
      const minutes = Number.isInteger(a.durationMinutes) && a.durationMinutes! >= 15 && a.durationMinutes! <= 720 ? a.durationMinutes! : 60;
      const location = resolvePlace(txt(a.destination, 160), tastes, here) || null;
      actions.push({ kind: "calendar", label, event: { title, startsAt, endsAt: new Date(start + minutes * 60_000).toISOString(), location } });
    }
  }
  const trip = buildTrip(raw.trip, nowMs, tastes.city ?? null);
  // A trip always gets real hotel options from Google (one Places search), even if the model forgot the hotel action.
  if (trip && trip.nights > 0 && !actions.some(a => a.kind === "hotel")) {
    actions.push({ kind: "hotel", label: `Hotéis em ${trip.destination}`.slice(0, 60),
      href: trip.links.find(l => l.kind === "hotel")!.href, search: { query: "hotel", kind: "lodging", city: trip.destination } });
  }
  return { summary, steps, actions, trip };
}

/** Uber deep link to a place found on Google. */
export function uberTo(address: string) {
  return `https://m.uber.com/ul/?action=setPickup&pickup=my_location&dropoff[formatted_address]=${enc(address)}`;
}
