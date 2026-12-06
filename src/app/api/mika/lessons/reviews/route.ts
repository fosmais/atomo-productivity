import { NextResponse } from "next/server";
import { noStore, requireUser } from "@/lib/supabase/route-auth";

type ReviewRow = { id: string; stage: number; due_at: string; session_id: string; mika_teacher_sessions: { topic: string; level: string; journey_id: string | null; duration_minutes: number | null } | null };

/** Reviews due now (owner-only via RLS). */
export async function GET() {
  const auth = await requireUser();
  if ("response" in auth) return auth.response;
  const { data, error } = await auth.supabase.from("myryra_lesson_reviews")
    .select("id,stage,due_at,session_id,mika_teacher_sessions(topic,level,journey_id,duration_minutes)")
    .is("completed_at", null).lte("due_at", new Date().toISOString())
    .order("due_at", { ascending: true }).limit(10);
  if (error) return NextResponse.json({ error: "Revisões indisponíveis." }, { status: 503, headers: noStore });
  const reviews = ((data ?? []) as unknown as ReviewRow[])
    .filter(r => r.mika_teacher_sessions)
    .map(r => ({ id: r.id, stage: r.stage, dueAt: r.due_at, sessionId: r.session_id, topic: r.mika_teacher_sessions!.topic, level: r.mika_teacher_sessions!.level, journeyId: r.mika_teacher_sessions!.journey_id, durationMinutes: r.mika_teacher_sessions!.duration_minutes }));
  return NextResponse.json({ reviews }, { headers: noStore });
}
