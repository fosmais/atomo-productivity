import { createHash } from "node:crypto";
import { createSupabaseAdmin } from "@/lib/supabase/admin";
import { buildIcs, saoPauloDate, type FeedEvent } from "@/lib/calendar/ics";

type Context = { params: Promise<{ token: string }> };
const tokenPattern = /^[A-Za-z0-9_-]{43}$/;
const notFound = () => new Response("Not found", { status: 404, headers: { "Cache-Control": "no-store" } });

/** Public, read-only ICS feed. The secret token in the URL is the only credential. */
export async function GET(_request: Request, context: Context) {
  const raw = (await context.params).token.replace(/\.ics$/i, "");
  if (!tokenPattern.test(raw)) return notFound();
  const hash = createHash("sha256").update(raw).digest("hex");
  let admin;
  try { admin = createSupabaseAdmin(); } catch { return new Response("Unavailable", { status: 503 }); }
  const { data: feed, error } = await admin.from("myryra_calendar_feeds").select("owner_id,last_accessed_at").eq("token_hash", hash).maybeSingle();
  if (error) return new Response("Unavailable", { status: 503 });
  if (!feed) return notFound();
  const ownerId = feed.owner_id as string;
  const now = Date.now();
  if (!feed.last_accessed_at || now - Date.parse(feed.last_accessed_at) > 3_600_000)
    await admin.from("myryra_calendar_feeds").update({ last_accessed_at: new Date(now).toISOString() }).eq("owner_id", ownerId);

  const { data: journeys } = await admin.from("myryra_journeys").select("id,title").eq("owner_id", ownerId).eq("status", "active").limit(50);
  const titles = new Map((journeys ?? []).map(j => [j.id as string, j.title as string]));
  const events: FeedEvent[] = [];
  if (titles.size) {
    const { data: missions } = await admin.from("myryra_journey_missions").select("id,title,due_at,journey_id,status")
      .in("journey_id", [...titles.keys()]).neq("status", "completed").not("due_at", "is", null).limit(300);
    for (const m of missions ?? []) {
      events.push({ uid: "mission-" + m.id, title: "🎯 " + m.title, allDayDate: saoPauloDate(m.due_at as string), description: "Jornada: " + (titles.get(m.journey_id as string) ?? "MYRYRA") + "\nAbra em https://www.myryra.com/journey" });
    }
  }
  const since = new Date(now - 30 * 86_400_000).toISOString();
  const { data: lessons } = await admin.from("mika_teacher_sessions").select("id,topic,scheduled_at,duration_minutes,status")
    .eq("owner_id", ownerId).eq("status", "active").not("scheduled_at", "is", null).gte("scheduled_at", since).limit(200);
  for (const l of lessons ?? []) {
    events.push({ uid: "lesson-" + l.id, title: "📚 Aula: " + l.topic, startIso: l.scheduled_at as string, minutes: (l.duration_minutes as number | null) ?? 30, description: "Aula com a MIKA Professora\nhttps://www.myryra.com/mika-professora" });
  }
  // Appointments from the MYRYRA agenda (incl. those created by the MIKA Concierge). Lessons already come above.
  const { data: appointments } = await admin.from("events").select("id,title,starts_at,ends_at,location")
    .eq("user_id", ownerId).is("deleted_at", null).is("teacher_session_id", null).gte("starts_at", since).order("starts_at").limit(300);
  for (const a of appointments ?? []) {
    const minutes = Math.round((Date.parse(a.ends_at as string) - Date.parse(a.starts_at as string)) / 60_000);
    events.push({ uid: "event-" + a.id, title: a.title as string, startIso: a.starts_at as string, minutes: Number.isFinite(minutes) && minutes > 0 ? minutes : 60,
      location: (a.location as string | null) ?? undefined, description: "Agenda MYRYRA\nhttps://www.myryra.com/dashboard#vyra-calendar" });
  }
  return new Response(buildIcs(events, new Date(now).toISOString()), {
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": 'inline; filename="myryra.ics"',
      "Cache-Control": "private, max-age=900",
      "X-Robots-Tag": "noindex",
    },
  });
}
