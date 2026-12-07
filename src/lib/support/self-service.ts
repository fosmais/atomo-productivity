import "server-only";
import { createSupabaseAdmin } from "@/lib/supabase/admin";
import { asaasApi, asaasBaseUrl } from "@/lib/billing/asaas";

/**
 * MIKA support level 1 — read-only facts about the signed-in person's own plan and open charge.
 * Every write (cancel renewal, refund request) still goes through its own confirmed endpoint.
 */
export type SelfServiceIntent = "pay" | "plan_status" | "cancel_renewal" | "refund";
const PLAN_NAME: Record<string, string> = { free: "Free", pro: "Pro", premium: "Premium" };

export type PlanSnapshot = {
  plan: string; planName: string; status: string; provider: string | null;
  until: string | null; renews: boolean; paid: boolean; firstPaidAt: string | null; refundEligible: boolean;
};
export type OpenCharge = {
  value: number; dueDate: string; overdue: boolean; invoiceUrl: string | null;
  pix: { payload: string; image: string | null; expiresAt: string | null } | null;
} | null;

export async function planSnapshot(userId: string): Promise<{ snapshot: PlanSnapshot; subscriptionId: string | null }> {
  const admin = createSupabaseAdmin();
  const [{ data: sub }, { data: link }, { data: first }] = await Promise.all([
    admin.from("billing_subscriptions").select("plan_id,status,provider,current_period_end,cancel_at_period_end").eq("user_id", userId).maybeSingle(),
    admin.from("asaas_subscription_links").select("asaas_subscription_id,canceled_at,created_at").eq("user_id", userId).order("created_at", { ascending: false }).limit(1).maybeSingle(),
    admin.from("billing_payment_activations").select("created_at").eq("user_id", userId).order("created_at", { ascending: true }).limit(1).maybeSingle(),
  ]);
  const active = Boolean(sub && ["active", "trialing", "past_due"].includes(sub.status) && sub.plan_id !== "free");
  const paid = active && sub?.provider === "asaas";
  const firstPaidAt = first?.created_at ?? null;
  return {
    subscriptionId: link && !link.canceled_at ? link.asaas_subscription_id : null,
    snapshot: {
      plan: active ? sub!.plan_id : "free", planName: PLAN_NAME[active ? sub!.plan_id : "free"] ?? "Free",
      status: sub?.status ?? "inactive", provider: sub?.provider ?? null,
      until: active ? sub!.current_period_end : null,
      renews: paid && !sub!.cancel_at_period_end && !link?.canceled_at,
      paid, firstPaidAt,
      // Código de Defesa do Consumidor: desistência em até 7 dias da primeira contratação.
      refundEligible: paid && Boolean(firstPaidAt) && Date.now() - new Date(firstPaidAt!).getTime() <= 7 * 86_400_000,
    },
  };
}

const ASAAS_INVOICE = /^https:\/\/(www\.)?asaas\.com\//;

/** First pending/overdue charge of the person's own Asaas subscription, with the Pix QR code. */
export async function openCharge(subscriptionId: string | null): Promise<OpenCharge> {
  if (!subscriptionId || !asaasBaseUrl()) return null;
  const list = await asaasApi("GET", `/subscriptions/${subscriptionId}/payments`) as { data?: Record<string, unknown>[] };
  const open = (list.data ?? [])
    .filter(p => p.status === "PENDING" || p.status === "OVERDUE")
    .sort((a, b) => String(a.dueDate).localeCompare(String(b.dueDate)))[0];
  if (!open || typeof open.id !== "string") return null;
  let pix: NonNullable<OpenCharge>["pix"] = null;
  try {
    const q = await asaasApi("GET", `/payments/${open.id}/pixQrCode`) as { payload?: unknown; encodedImage?: unknown; expirationDate?: unknown };
    if (typeof q.payload === "string" && q.payload.length < 1000) pix = {
      payload: q.payload,
      image: typeof q.encodedImage === "string" && /^[A-Za-z0-9+/=]+$/.test(q.encodedImage) && q.encodedImage.length < 200_000 ? q.encodedImage : null,
      expiresAt: typeof q.expirationDate === "string" ? q.expirationDate : null,
    };
  } catch { pix = null; }
  return {
    value: Number(open.value) || 0,
    dueDate: String(open.dueDate ?? ""),
    overdue: open.status === "OVERDUE",
    invoiceUrl: typeof open.invoiceUrl === "string" && ASAAS_INVOICE.test(open.invoiceUrl) ? open.invoiceUrl : null,
    pix,
  };
}

/** Keyword fallback when the AI is unavailable. */
export function detectIntent(text: string): SelfServiceIntent | null {
  const t = text.toLowerCase();
  if (/reembols|estorn|devolu|desist/.test(t)) return "refund";
  if (/cancel/.test(t)) return "cancel_renewal";
  if (/\bpix\b|2[ªa]? ?via|boleto|pagar|pagamento (atrasad|pendente|em aberto)|fatura/.test(t)) return "pay";
  if (/meu plano|qual (é )?meu plano|at[eé] quando|pr[oó]xima cobran|renova/.test(t)) return "plan_status";
  return null;
}
