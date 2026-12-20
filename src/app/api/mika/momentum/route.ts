import { NextResponse } from "next/server";
import { noStore, requireUser } from "@/lib/supabase/route-auth";
import { idleDays, isComeback, lastDays, medalFor, weeksStreak } from "@/lib/engagement/momentum";

/** "Voltar rápido": weeks in a row with a proven mission, medal, comeback state and the next step. Read-only. */
export async function GET() {
  const auth = await requireUser();
  if ("response" in auth) return auth.response;
  const { supabase, user } = auth;
  const { data: journeys, error } = await supabase.from("myryra_journeys").select("id,title,status").eq("owner_id", user.id).limit(50);
  if (error) return NextResponse.json({ error: "Indisponível." }, { status: 503, headers: noStore });
  const ids = (journeys ?? []).map(j => j.id as string);
  if (!ids.length) return NextResponse.json({ streak: 0, idle: null, comeback: false, medal: medalFor(0), next: null, days: lastDays([], Date.now()), doneToday: false }, { headers: noStore });
  const { data: missions } = await supabase.from("myryra_journey_missions").select("journey_id,title,status,due_at,completed_at").in("journey_id", ids).limit(5000);
  const done = (missions ?? []).map(m => m.completed_at as string | null).filter((d): d is string => !!d);
  const active = new Set((journeys ?? []).filter(j => j.status === "active").map(j => j.id as string));
  const pending = (missions ?? []).filter(m => !m.completed_at && m.status !== "completed" && active.has(m.journey_id as string))
    .sort((a, b) => (a.due_at ? Date.parse(a.due_at as string) : Infinity) - (b.due_at ? Date.parse(b.due_at as string) : Infinity));
  const now = Date.now();
  const streak = weeksStreak(done, now);
  const idle = idleDays(done, now);
  const n = pending[0];
  // Continuidade diária: last 7 days with a step taken; today's step done or not.
  const days = lastDays((missions ?? []).filter(m => m.status === "completed" && m.completed_at).map(m => m.completed_at as string), now);
  return NextResponse.json({
    streak, idle, comeback: isComeback(idle), medal: medalFor(streak), days, doneToday: days[days.length - 1].done,
    next: n ? { title: String(n.title).replace(/^(Semana|Mês) \d+: /, ""), journey: (journeys ?? []).find(j => j.id === n.journey_id)?.title ?? "" } : null,
  }, { headers: noStore });
}
