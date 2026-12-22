import "server-only";
import { createHash } from "node:crypto";
import { createSupabaseAdmin } from "@/lib/supabase/admin";
import { asaasApi } from "@/lib/billing/asaas";
import { closeOpenTrialCheckout } from "@/lib/billing/trial";
import { BILLING_PLANS, planPriceCents, type BillingCycle } from "@/lib/billing/plans";

type PaidPlan = "pro" | "premium";
type Payment = { id?: unknown; status?: unknown; invoiceUrl?: unknown; dueDate?: unknown };

const todaySaoPaulo = () => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date());

async function firstOpenInvoice(subscriptionId: string): Promise<string | null> {
  const list = await asaasApi("GET", `/subscriptions/${subscriptionId}/payments`) as { data?: Payment[] };
  const open = (list.data ?? []).find(p => p.status === "PENDING" || p.status === "OVERDUE");
  return open && typeof open.invoiceUrl === "string" && /^https:\/\/([a-z0-9-]+\.)*asaas\.com\//.test(open.invoiceUrl) ? open.invoiceUrl : null;
}

/**
 * Starts a subscription and returns the Asaas-hosted invoice URL (Pix, boleto or card chosen by the customer).
 * MYRYRA never receives card data. Access is granted later, only by the verified webhook.
 */
export async function startCheckout(input: { userId: string; email: string; name: string; cpfCnpj: string; plan: PaidPlan; cycle: BillingCycle }): Promise<{ invoiceUrl: string; reused: boolean }> {
  const admin = createSupabaseAdmin();

  // An active paid plan must be managed (cancel/upgrade via support), not duplicated.
  const { data: current } = await admin.from("billing_subscriptions").select("plan_id,status,current_period_end").eq("user_id", input.userId).maybeSingle();
  if (current && current.status === "active" && current.current_period_end && Date.parse(current.current_period_end) > Date.now())
    throw Object.assign(new Error("Você já tem um plano ativo."), { code: "ALREADY_ACTIVE" });

  // A trial page left open must not turn into a second subscription next to this one.
  if (await closeOpenTrialCheckout(input.userId)) throw Object.assign(new Error("O teste grátis já começou."), { code: "ALREADY_ACTIVE" });

  // Reuse an open (not canceled) subscription and its pending invoice instead of creating a new one.
  const { data: openLinks } = await admin.from("asaas_subscription_links").select("asaas_subscription_id,plan_id,cycle").eq("user_id", input.userId).is("canceled_at", null).order("created_at", { ascending: false }).limit(1);
  const open = openLinks?.[0];
  if (open) {
    if (open.plan_id === input.plan && open.cycle === input.cycle) {
      const url = await firstOpenInvoice(open.asaas_subscription_id);
      if (url) return { invoiceUrl: url, reused: true };
    }
    // Different choice: cancel the unpaid subscription before creating the new one.
    await asaasApi("DELETE", `/subscriptions/${open.asaas_subscription_id}`);
    await admin.rpc("myryra_billing_mark_canceled", { p_subscription_id: open.asaas_subscription_id });
  }

  // Customer (one per user).
  let { data: customer } = await admin.from("asaas_customer_links").select("asaas_customer_id").eq("user_id", input.userId).maybeSingle();
  if (!customer) {
    const remote = await asaasApi("POST", "/customers", {
      name: input.name, email: input.email, cpfCnpj: input.cpfCnpj, externalReference: input.userId, notificationDisabled: false,
    }) as { id?: unknown };
    if (typeof remote.id !== "string" || !/^cus_[A-Za-z0-9_-]+$/.test(remote.id)) throw new Error("Cadastro no Asaas sem identificador válido.");
    const { error } = await admin.from("asaas_customer_links").insert({ user_id: input.userId, asaas_customer_id: remote.id });
    if (error) throw new Error("Cliente criado no Asaas, mas o vínculo local falhou: requer recuperação.");
    customer = { asaas_customer_id: remote.id };
  }

  const amountCents = planPriceCents(input.plan, input.cycle);
  const fingerprint = createHash("sha256").update(`${input.userId}:${input.plan}:${input.cycle}:${Date.now()}`).digest("hex");
  const { data: op } = await admin.from("asaas_provisioning_operations").insert({
    user_id: input.userId, operation_type: "subscription", operation_key: `subscription:${input.userId}:${fingerprint}`, request_fingerprint: fingerprint,
    state: "reserved", expected_customer_id: customer.asaas_customer_id, expected_plan_id: input.plan, expected_billing_type: "UNDEFINED", expected_amount_cents: amountCents,
  }).select("id").single();

  let remote: { id?: unknown; customer?: unknown };
  try {
    remote = await asaasApi("POST", "/subscriptions", {
      customer: customer.asaas_customer_id,
      billingType: "UNDEFINED",          // customer picks Pix, boleto or card on the Asaas page
      value: amountCents / 100,
      nextDueDate: todaySaoPaulo(),
      cycle: input.cycle,
      description: `MYRYRA ${BILLING_PLANS[input.plan].name} ${input.cycle === "YEARLY" ? "anual" : "mensal"}`,
      externalReference: input.userId,
    }) as { id?: unknown; customer?: unknown };
  } catch (error) {
    if (op) await admin.from("asaas_provisioning_operations").update({ state: "needs_recovery", last_error: "subscription_create_uncertain", updated_at: new Date().toISOString() }).eq("id", op.id);
    throw error;
  }
  if (typeof remote.id !== "string" || !/^sub_[A-Za-z0-9_-]+$/.test(remote.id) || remote.customer !== customer.asaas_customer_id)
    throw new Error("Assinatura Asaas divergente.");
  const { error: linkError } = await admin.from("asaas_subscription_links").insert({
    asaas_subscription_id: remote.id, user_id: input.userId, asaas_customer_id: customer.asaas_customer_id, plan_id: input.plan, cycle: input.cycle,
  });
  if (linkError) throw new Error("Assinatura criada no Asaas, mas o vínculo local falhou: requer recuperação.");
  if (op) await admin.from("asaas_provisioning_operations").update({ state: "completed", provider_id: remote.id, updated_at: new Date().toISOString() }).eq("id", op.id);

  const url = await firstOpenInvoice(remote.id);
  if (!url) throw new Error("Assinatura criada, mas a página de pagamento ainda não está disponível. Tente de novo em instantes.");
  return { invoiceUrl: url, reused: false };
}

/** Cancels future charges; access continues until the paid period ends. */
export async function cancelSubscription(userId: string): Promise<{ accessUntil: string | null }> {
  const admin = createSupabaseAdmin();
  const { data: links } = await admin.from("asaas_subscription_links").select("asaas_subscription_id").eq("user_id", userId).is("canceled_at", null);
  if (!links?.length) throw Object.assign(new Error("Nenhuma assinatura ativa para cancelar."), { code: "NOT_FOUND" });
  for (const link of links) {
    await asaasApi("DELETE", `/subscriptions/${link.asaas_subscription_id}`);
    const { error } = await admin.rpc("myryra_billing_mark_canceled", { p_subscription_id: link.asaas_subscription_id });
    if (error) throw new Error("Cancelado no Asaas, mas o registro local falhou: requer recuperação.");
  }
  const { data: sub } = await admin.from("billing_subscriptions").select("current_period_end").eq("user_id", userId).maybeSingle();
  return { accessUntil: sub?.current_period_end ?? null };
}

/** Webhook side: verify the payment with Asaas itself, then activate exactly once. */
export async function activateVerifiedPayment(paymentId: string): Promise<"activated" | "ignored"> {
  if (!/^pay_[A-Za-z0-9_-]+$/.test(paymentId)) return "ignored";
  const payment = await asaasApi("GET", `/payments/${paymentId}`) as Payment & { subscription?: unknown; customer?: unknown };
  if (payment.id !== paymentId || (payment.status !== "CONFIRMED" && payment.status !== "RECEIVED")) return "ignored";
  if (typeof payment.subscription !== "string" || typeof payment.customer !== "string" || typeof payment.dueDate !== "string") return "ignored";
  const admin = createSupabaseAdmin();
  const { data: link } = await admin.from("asaas_subscription_links").select("asaas_customer_id").eq("asaas_subscription_id", payment.subscription).maybeSingle();
  if (!link || link.asaas_customer_id !== payment.customer) return "ignored";
  const { error } = await admin.rpc("myryra_billing_activate_payment", { p_payment_id: paymentId, p_subscription_id: payment.subscription, p_due_date: payment.dueDate });
  if (error) throw new Error("Falha ao ativar o plano.");
  return "activated";
}

/** Pull-based activation: when the user comes back from the Asaas page, re-check their payments. */
export async function syncUserPayments(userId: string): Promise<number> {
  const admin = createSupabaseAdmin();
  const { data: links } = await admin.from("asaas_subscription_links").select("asaas_subscription_id").eq("user_id", userId).order("created_at", { ascending: false }).limit(3);
  let activated = 0;
  for (const link of links ?? []) {
    const list = await asaasApi("GET", `/subscriptions/${link.asaas_subscription_id}/payments`) as { data?: Payment[] };
    for (const p of list.data ?? []) {
      if ((p.status === "CONFIRMED" || p.status === "RECEIVED") && typeof p.id === "string" && (await activateVerifiedPayment(p.id)) === "activated") activated++;
    }
  }
  return activated;
}
