import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { getUserEntitlements } from "./entitlements";

/**
 * Plan limits are enforced only when BILLING_ENTITLEMENTS_ENABLED=true,
 * so production keeps today's behavior until paid plans go live.
 * Counts use the caller's RLS-scoped client; plan comes from server billing records only.
 */
export function planLimitsEnforced(): boolean {
  return process.env.BILLING_ENTITLEMENTS_ENABLED === "true";
}

export type LimitDenial = { error: string; code: "PLAN_LIMIT_JOURNEYS" | "PLAN_LIMIT_BUDDIES" | "PLAN_FEATURE"; upgradeUrl: "/planos" };

const planName = (id: string) => (id === "premium" ? "Premium" : id === "pro" ? "Pro" : "Free");

/** Can this user have one more active journey? Pass excludeJourneyId when reactivating an existing one. */
export async function checkActiveJourneyLimit(supabase: SupabaseClient, userId: string, excludeJourneyId?: string): Promise<LimitDenial | null> {
  if (!planLimitsEnforced()) return null;
  const ent = await getUserEntitlements(userId);
  if (ent.activeJourneys === null) return null;
  let query = supabase.from("myryra_journeys").select("id", { count: "exact", head: true }).eq("owner_id", userId).eq("status", "active");
  if (excludeJourneyId) query = query.neq("id", excludeJourneyId);
  const { count, error } = await query;
  if (error) throw new Error("Não foi possível verificar o limite do plano.");
  if ((count ?? 0) < ent.activeJourneys) return null;
  const n = ent.activeJourneys;
  return {
    error: `Seu plano ${planName(ent.planId)} permite ${n} jornada${n > 1 ? "s" : ""} ativa${n > 1 ? "s" : ""} por vez. Pause ou conclua uma jornada para começar outra, ou conheça os planos para ter mais.`,
    code: "PLAN_LIMIT_JOURNEYS",
    upgradeUrl: "/planos",
  };
}

/** Can this journey get one more buddy (pending invite or accepted, not ended)? */
export async function checkBuddyLimit(supabase: SupabaseClient, userId: string, journeyId: string): Promise<LimitDenial | null> {
  if (!planLimitsEnforced()) return null;
  const ent = await getUserEntitlements(userId);
  const { count, error } = await supabase.from("myryra_journey_buddies").select("id", { count: "exact", head: true })
    .eq("owner_id", userId).eq("journey_id", journeyId).is("ended_at", null);
  if (error) throw new Error("Não foi possível verificar o limite do plano.");
  if ((count ?? 0) < ent.buddiesPerJourney) return null;
  return {
    error: `Seu plano ${planName(ent.planId)} permite ${ent.buddiesPerJourney} pessoa${ent.buddiesPerJourney > 1 ? "s" : ""} na dupla desta jornada. Conheça os planos para convidar mais gente.`,
    code: "PLAN_LIMIT_BUDDIES",
    upgradeUrl: "/planos",
  };
}

/** Plan generated from an uploaded document (e.g. an exam notice) is a Pro/Premium feature. */
export async function checkDocumentPlanFeature(userId: string): Promise<LimitDenial | null> {
  if (!planLimitsEnforced()) return null;
  const ent = await getUserEntitlements(userId);
  if (ent.hasFeature("document_plan")) return null;
  return {
    error: "Montar o plano a partir de um documento (como o edital) faz parte dos planos Pro e Premium. Você ainda pode criar sua jornada contando sua meta para a MIKA.",
    code: "PLAN_FEATURE",
    upgradeUrl: "/planos",
  };
}
