import { NextResponse } from "next/server";
import { noStore, requireUser } from "@/lib/supabase/route-auth";

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/** Lessons and spaced reviews done for one journey (own rows only). Read-only: missions still need proof. */
export async function GET(request: Request) {
  const journeyId = new URL(request.url).searchParams.get("journeyId");
  if (!journeyId || !uuid.test(journeyId)) return NextResponse.json({ error: "Jornada inválida." }, { status: 400, headers: noStore });
  const auth = await requireUser();
  if ("response" in auth) return auth.response;
  const { data: lessons, error } = await auth.supabase.from("mika_teacher_sessions").select("id,topic,created_at")
    .eq("owner_id", auth.user.id).eq("journey_id", journeyId).order("created_at", { ascending: false }).limit(200);
  if (error) return NextResponse.json({ error: "Estudo indisponível agora." }, { status: 503, headers: noStore });
  const ids = (lessons ?? []).map(l => l.id);
  let reviews = 0;
  if (ids.length) {
    const { count } = await auth.supabase.from("myryra_lesson_reviews").select("id", { count: "exact", head: true })
      .eq("owner_id", auth.user.id).in("session_id", ids).not("completed_at", "is", null);
    reviews = count ?? 0;
  }
  return NextResponse.json({ lessons: ids.length, reviews, lastTopic: lessons?.[0]?.topic ?? null }, { headers: noStore });
}
