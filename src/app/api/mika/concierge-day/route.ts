import { NextResponse } from "next/server";
import { noStore, requireUser } from "@/lib/supabase/route-auth";
import { isPhysicalPlace, leaveBy, prepChecklist, weatherAdvice, type WeatherHour } from "@/lib/concierge/day";

const SP_OFFSET = 3 * 3_600_000; // São Paulo, UTC-03:00

function spDay(offsetDays: number, now: Date) {
  const local = new Date(now.getTime() - SP_OFFSET + offsetDays * 86_400_000);
  const day = local.toISOString().slice(0, 10);
  return { day, start: new Date(day + "T00:00:00-03:00").toISOString(), end: new Date(day + "T23:59:59.999-03:00").toISOString() };
}

/** Free public forecast (Open-Meteo, no key). Only the city name leaves MYRYRA. */
async function forecast(city: string, day: string, fromHour: number, when: "hoje" | "amanha"): Promise<{ place: string; advice: string[] } | null> {
  try {
    const signal = AbortSignal.timeout(3500);
    const geo = await fetch(`https://geocoding-api.open-meteo.com/v1/search?count=1&language=pt&name=${encodeURIComponent(city)}`, { signal, next: { revalidate: 86_400 } }).then(r => r.ok ? r.json() : null);
    const g = geo?.results?.[0];
    if (!g || typeof g.latitude !== "number") return null;
    const f = await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${g.latitude}&longitude=${g.longitude}&hourly=temperature_2m,precipitation_probability&timezone=America%2FSao_Paulo&start_date=${day}&end_date=${day}`, { signal, next: { revalidate: 1800 } }).then(r => r.ok ? r.json() : null);
    const times: string[] = f?.hourly?.time ?? [];
    const hours: WeatherHour[] = times.map((t, i) => ({ hour: Number(t.slice(11, 13)), temperature: Number(f.hourly.temperature_2m?.[i] ?? 0), rainProbability: Number(f.hourly.precipitation_probability?.[i] ?? 0) }));
    return { place: String(g.name), advice: weatherAdvice(hours, fromHour, when) };
  } catch { return null; }
}

/** Read-only: today's departures, tomorrow's preparation, weather. No AI, no writes. */
export async function GET() {
  const auth = await requireUser();
  if ("response" in auth) return auth.response;
  const { supabase, user } = auth;
  const now = new Date();
  const today = spDay(0, now), tomorrow = spDay(1, now);

  const [{ data: tasteRow }, { data: events, error }] = await Promise.all([
    supabase.from("myryra_user_tastes").select("tastes").eq("owner_id", user.id).maybeSingle(),
    supabase.from("events").select("id,title,starts_at,location,notes").eq("user_id", user.id).is("deleted_at", null)
      .gte("starts_at", now.toISOString()).lte("starts_at", new Date(now.getTime() + 8 * 86_400_000).toISOString()).order("starts_at").limit(40),
  ]);
  if (error) return NextResponse.json({ error: "Concierge indisponível agora." }, { status: 503, headers: noStore });
  const tastes = (tasteRow?.tastes ?? {}) as { transport?: string; travelMinutes?: number; city?: string };

  const departures = (events ?? []).filter(e => e.starts_at <= today.end && isPhysicalPlace(e.location)).slice(0, 4).map(e => {
    const l = leaveBy(e.starts_at, tastes.transport, tastes.travelMinutes);
    return { id: e.id, title: e.title, startsAt: e.starts_at, location: e.location as string, leaveAt: l.leaveAtIso, travel: l.travel, margin: l.margin, estimated: l.estimated, checklist: prepChecklist(e.title, e.notes) };
  });
  const prepare = (events ?? []).filter(e => e.starts_at >= tomorrow.start && e.starts_at <= tomorrow.end).map(e => ({ id: e.id, title: e.title, startsAt: e.starts_at, location: isPhysicalPlace(e.location) ? e.location as string : null, checklist: prepChecklist(e.title, e.notes) }))
    .filter(e => e.checklist.length > 0).slice(0, 3);
  const upcoming = (events ?? []).filter(e => e.starts_at > tomorrow.end).slice(0, 5)
    .map(e => ({ id: e.id, title: e.title, startsAt: e.starts_at, location: isPhysicalPlace(e.location) ? e.location as string : null }));
  // Only what is still ahead: from now until 22h; from 20h on, tomorrow's forecast is the useful one.
  const hourSP = Number(new Intl.DateTimeFormat("en-GB", { hour: "2-digit", hourCycle: "h23", timeZone: "America/Sao_Paulo" }).format(now));
  const weather = !tastes.city ? null : hourSP >= 20 ? await forecast(tastes.city, tomorrow.day, 7, "amanha") : await forecast(tastes.city, today.day, hourSP, "hoje");

  return NextResponse.json({ departures, prepare, upcoming, weather, hasCity: Boolean(tastes.city), hasTravel: Boolean(tastes.travelMinutes) }, { headers: noStore });
}
