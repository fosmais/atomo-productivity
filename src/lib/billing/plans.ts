/**
 * MYRYRA MVP 1 — catálogo comercial e limites.
 * Configuração compartilhada: NÃO concede acesso por si só.
 * O servidor deve consultar uma assinatura verificada e aplicar as cotas
 * antes de executar chamadas pagas à IA.
 */
export const BILLING_PLANS = {
  free: {
    id: "free",
    name: "Free",
    monthlyPriceCents: 0,
    yearlyPriceCents: 0,
    currency: "BRL",
    aiMessagesPerDay: 10,
    activeJourneys: 1,
    buddiesPerJourney: 1,
    features: ["agenda", "tasks", "calendar_basic", "what_now_basic"],
  },
  pro: {
    id: "pro",
    name: "Pro",
    monthlyPriceCents: 2990,
    yearlyPriceCents: 29900, // 2 meses grátis
    currency: "BRL",
    aiMessagesPerDay: 100,
    activeJourneys: 5,
    buddiesPerJourney: 3,
    features: ["agenda", "tasks", "smart_calendar", "what_now", "daily_briefing", "autopilot", "weekly_intelligence", "document_plan"],
  },
  premium: {
    id: "premium",
    name: "Premium",
    monthlyPriceCents: 4990,
    yearlyPriceCents: 49900, // 2 meses grátis
    currency: "BRL",
    aiMessagesPerDay: 250,
    activeJourneys: null, // ilimitadas
    buddiesPerJourney: 3,
    features: ["agenda", "tasks", "smart_calendar", "what_now", "daily_briefing", "autopilot", "weekly_intelligence", "advanced_insights", "goals", "document_plan", "futures_simulator"],
  },
} as const;

export type BillingPlanId = keyof typeof BILLING_PLANS;
export type BillingFeature = (typeof BILLING_PLANS)[BillingPlanId]["features"][number];

export function isBillingPlanId(value: unknown): value is BillingPlanId {
  return typeof value === "string" && Object.prototype.hasOwnProperty.call(BILLING_PLANS, value);
}

export function getBillingPlan(value: unknown) {
  return BILLING_PLANS[isBillingPlanId(value) ? value : "free"];
}

/** Never use a plan supplied by the browser for authorization. */
export function hasBillingFeature(plan: BillingPlanId, feature: string): boolean {
  return (BILLING_PLANS[plan].features as readonly string[]).includes(feature);
}

export type BillingCycle = "MONTHLY" | "YEARLY";
export function planPriceCents(plan: "pro" | "premium", cycle: BillingCycle): number {
  return cycle === "YEARLY" ? BILLING_PLANS[plan].yearlyPriceCents : BILLING_PLANS[plan].monthlyPriceCents;
}
