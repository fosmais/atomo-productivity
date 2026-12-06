import { NextResponse } from "next/server";
import { noStore, requireUser } from "@/lib/supabase/route-auth";

/** Read-only weekly review: what the user proved in the last 7 days and what is next. */
export async function GET() {
  const auth = await requireUser();
  if ("response" in auth) return auth.response;
  const { supabase, user } = auth;
  const since = new Date(Date.now() - 7 * 86_400_000).toISOString();
  const { data: journeys, error } = await supabase.from("myryra_journeys").select("id").eq("owner_id", user.id).eq("status", "active").limit(50);
  if (error) return NextResponse.json({ error: "Resumo indisponível." }, { status: 503, headers: noStore });
  const ids = (journeys ?? []).map(j => j.id);
  let proved = 0, pending = 0;
  if (ids.length) {
    const [{ count: c1 }, { count: c2 }] = await Promise.all([
      supabase.from("myryra_journey_missions").select("id", { count: "exact", head: true }).in("journey_id", ids).eq("status", "completed").gte("completed_at", since),
      supabase.from("myryra_journey_missions").select("id", { count: "exact", head: true }).in("journey_id", ids).neq("status", "completed"),
    ]);
    proved = c1 ?? 0; pending = c2 ?? 0;
  }
  const { count: lessons } = await supabase.from("mika_teacher_sessions").select("id", { count: "exact", head: true }).eq("owner_id", user.id).gte("created_at", since);
  const { count: reviews, error: reviewsError } = await supabase.from("myryra_lesson_reviews").select("id", { count: "exact", head: true }).gte("completed_at", since);
  return NextResponse.json({ proved, lessons: lessons ?? 0, reviews: reviewsError ? 0 : reviews ?? 0, pending, activeJourneys: ids.length }, { headers: noStore });
}
