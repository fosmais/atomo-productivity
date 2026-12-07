import { NextResponse } from "next/server";
import { noStore, requireUser } from "@/lib/supabase/route-auth";
import { computeSubjects } from "@/lib/learning/mastery";

/** Mastery per subject for the signed-in person (read-only, own rows via RLS). */
export async function GET() {
  const auth = await requireUser();
  if ("response" in auth) return auth.response;
  const [{ data: lessons, error }, { data: reviews }] = await Promise.all([
    auth.supabase.from("mika_teacher_sessions").select("id,topic,level,created_at").eq("owner_id", auth.user.id).order("created_at", { ascending: false }).limit(300),
    auth.supabase.from("myryra_lesson_reviews").select("session_id,stage,completed_at").eq("owner_id", auth.user.id).not("completed_at", "is", null).limit(900),
  ]);
  if (error) return NextResponse.json({ error: "Progresso indisponível agora." }, { status: 503, headers: noStore });
  return NextResponse.json({ subjects: computeSubjects(lessons ?? [], reviews ?? []) }, { headers: noStore });
}
