import { NextResponse } from "next/server";
import { noStore, requireUser } from "@/lib/supabase/route-auth";

/** São Paulo day window (UTC-03:00, no daylight saving since 2019). */
function saoPauloDay(now: Date) {
  const local = new Date(now.getTime() - 3 * 3_600_000);
  const day = local.toISOString().slice(0, 10);
  return { day, start: new Date(day + "T00:00:00-03:00").toISOString(), end: new Date(day + "T23:59:59.999-03:00").toISOString() };
}

/** Read-only "your day" summary for the Journey home. No AI, no writes. */
export async function GET() {
  const auth = await requireUser();
  if ("response" in auth) return auth.response;
  const { supabase, user } = auth;
  const { day, start, end } = saoPauloDay(new Date());

  const { data: journeys, error } = await supabase.from("myryra_journeys").select("id,title")
    .eq("owner_id", user.id).eq("status", "active").order("updated_at", { ascending: false }).limit(10);
  if (error) return NextResponse.json({ error: "Resumo indisponível." }, { status: 503, headers: noStore });

  const nextMissions: { journeyId: string; journeyTitle: string; title: string }[] = [];
  if (journeys?.length) {
    const { data: missions } = await supabase.from("myryra_journey_missions").select("journey_id,title,status,created_at")
      .in("journey_id", journeys.map(j => j.id)).neq("status", "completed").order("created_at", { ascending: true }).limit(200);
    for (const j of journeys) {
      const m = (missions ?? []).find(x => x.journey_id === j.id);
      if (m) nextMissions.push({ journeyId: j.id, journeyTitle: j.title, title: m.title });
    }
  }
  const { data: lessons } = await supabase.from("mika_teacher_sessions").select("id,topic,scheduled_at")
    .eq("owner_id", user.id).eq("status", "active").gte("scheduled_at", start).lte("scheduled_at", end).order("scheduled_at").limit(5);
  // Reviews table may not exist yet in every environment: treat errors as zero.
  const { count: reviewsDue, error: reviewsError } = await supabase.from("myryra_lesson_reviews")
    .select("id", { count: "exact", head: true }).is("completed_at", null).lte("due_at", new Date().toISOString());

  return NextResponse.json({
    day,
    nextMissions: nextMissions.slice(0, 3),
    lessonsToday: (lessons ?? []).map(l => ({ id: l.id, topic: l.topic, scheduledAt: l.scheduled_at })),
    reviewsDue: reviewsError ? 0 : reviewsDue ?? 0,
  }, { headers: noStore });
}
