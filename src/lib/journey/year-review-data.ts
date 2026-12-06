import "server-only";
import type { createClient } from "@/lib/supabase/server";
import { computeYearReview, type YearReview } from "./year-review";

type Client = Awaited<ReturnType<typeof createClient>>;

/** Reads only the caller's own rows (RLS) and computes the review. Never uses admin access. */
export async function loadYearReview(supabase: Client, userId: string, year: number): Promise<YearReview | null> {
  const from = `${year - 1}-12-31T00:00:00Z`;
  const to = `${year + 1}-01-02T00:00:00Z`;
  const [journeys, ledger, certificates, buddies, lessons] = await Promise.all([
    supabase.from("myryra_journeys").select("id,title,created_at").eq("owner_id", userId).limit(500),
    supabase.from("myryra_journey_myra_ledger").select("amount,created_at").eq("owner_id", userId).gte("created_at", from).lt("created_at", to).limit(5000),
    supabase.from("myryra_progress_certificates").select("issued_at,revoked_at").eq("owner_id", userId).gte("issued_at", from).lt("issued_at", to).limit(500),
    supabase.from("myryra_journey_buddies").select("accepted_at").eq("owner_id", userId).not("accepted_at", "is", null).limit(500),
    supabase.from("mika_teacher_sessions").select("created_at").eq("owner_id", userId).gte("created_at", from).lt("created_at", to).limit(5000),
  ]);
  if (journeys.error || ledger.error || certificates.error || buddies.error || lessons.error) return null;
  const journeyIds = (journeys.data ?? []).map(j => j.id);
  const missions = journeyIds.length
    ? await supabase.from("myryra_journey_missions").select("id,journey_id,status,completed_at").in("journey_id", journeyIds).eq("status", "completed").gte("completed_at", from).lt("completed_at", to).limit(10000)
    : { data: [], error: null };
  if (missions.error) return null;
  const missionIds = (missions.data ?? []).map(m => m.id);
  const learning = missionIds.length
    ? await supabase.from("myryra_journey_learning_progress").select("mission_id,assessment_passed,assessed_at").eq("owner_id", userId).in("mission_id", missionIds).limit(10000)
    : { data: [], error: null };
  if (learning.error) return null;
  return computeYearReview({
    year,
    journeys: journeys.data ?? [], missions: missions.data ?? [], learning: learning.data ?? [],
    ledger: ledger.data ?? [], certificates: certificates.data ?? [], buddies: buddies.data ?? [], lessons: lessons.data ?? [],
  });
}

export function reviewYearFromQuery(value: string | null, now = new Date()): number {
  const current = now.getUTCFullYear();
  const n = Number(value);
  return Number.isInteger(n) && n >= 2025 && n <= current ? n : current;
}
