import { NextResponse } from "next/server";
import { noStore, requireUser } from "@/lib/supabase/route-auth";
import { analyzeJourneyPace } from "@/lib/journey/realistic-plan";
import { classifyJourney, idleDaysSince, lifeBalance, lifeCost, lifeCostText } from "@/lib/life/life-panel";
import { planLimitsEnforced } from "@/lib/billing/plan-limits";
import { getUserEntitlements } from "@/lib/billing/entitlements";

/** Simulador de Futuros is a Premium highlight once plan limits are enforced; before that, everyone has it. Fails closed to the preview. */
async function futuresAccess(userId: string): Promise<"full" | "preview"> {
  if (!planLimitsEnforced()) return "full";
  try { return (await getUserEntitlements(userId)).hasFeature("futures_simulator") ? "full" : "preview"; } catch { return "preview"; }
}

/**
 * Roteiro 6/7 — "Painel da vida" (read-only): every active journey with progress, arrival at the
 * current pace and its Life Cost, plus Life Balance across the areas of life.
 */
export async function GET() {
  const auth = await requireUser();
  if ("response" in auth) return auth.response;
  const { supabase, user } = auth;
  const { data: journeys, error } = await supabase.from("myryra_journeys")
    .select("id,title,status,target_date,created_at").eq("owner_id", user.id).eq("status", "active").order("created_at", { ascending: true }).limit(20);
  if (error) return NextResponse.json({ error: "Indisponível." }, { status: 503, headers: noStore });
  const list = journeys ?? [];
  if (!list.length) return NextResponse.json({ journeys: [], balance: lifeBalance([]), futures: await futuresAccess(user.id) }, { headers: noStore });

  const [{ data: missions, error: missionsError }, { data: prefs }] = await Promise.all([
    supabase.from("myryra_journey_missions").select("journey_id,status,completed_at").in("journey_id", list.map(j => j.id as string)).limit(5000),
    supabase.from("planning_preferences").select("time_zone").eq("user_id", user.id).maybeSingle(),
  ]);
  if (missionsError) return NextResponse.json({ error: "Indisponível." }, { status: 503, headers: noStore });
  const timeZone = typeof prefs?.time_zone === "string" && prefs.time_zone ? prefs.time_zone : "America/Sao_Paulo";
  const now = new Date();
  const since30 = now.getTime() - 30 * 86_400_000;

  const rows = list.map(j => {
    const mine = (missions ?? []).filter(m => m.journey_id === j.id).map(m => ({ status: String(m.status), completed_at: (m.completed_at as string | null) ?? null }));
    const done = mine.filter(m => m.status === "completed");
    const target = j.target_date ? String(j.target_date).slice(0, 10) : null;
    const pace = analyzeJourneyPace(mine, { now, journeyCreatedAt: String(j.created_at), targetDate: target, timeZone });
    const last = done.map(m => m.completed_at).filter((d): d is string => !!d).sort().at(-1) ?? null;
    const idle = idleDaysSince(last, String(j.created_at), now.getTime());
    // Arrival at the current pace: the deadline when on track, otherwise the realistic date the pace analysis suggests.
    const projected = pace.status === "on_track" ? target : pace.suggestedTargetDate;
    const cost = lifeCost({ idle, projected, target });
    const area = classifyJourney(String(j.title));
    return {
      id: j.id as string, title: String(j.title), area, target, projected, pace: pace.status,
      done: done.length, total: mine.length, percent: mine.length ? Math.round((done.length / mine.length) * 100) : 0,
      idle, cost: cost.kind, costText: lifeCostText(cost), remaining: pace.remaining, observedPerWeek: pace.observedPerWeek,
      steps30: done.filter(m => m.completed_at && Date.parse(m.completed_at) >= since30).length,
    };
  });
  return NextResponse.json({ journeys: rows, balance: lifeBalance(rows), futures: await futuresAccess(user.id) }, { headers: noStore });
}
