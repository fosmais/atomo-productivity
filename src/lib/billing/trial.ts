import "server-only";
import { createHmac } from "node:crypto";
import { createSupabaseAdmin } from "@/lib/supabase/admin";
import { asaasApi } from "@/lib/billing/asaas";
import { BILLING_PLANS, planPriceCents, type BillingCycle } from "@/lib/billing/plans";

type PaidPlan = "pro" | "premium";
export const TRIAL_DAYS = 7;
const SITE = "https://www.myryra.com";
// Small MIKA image: Asaas Checkout requires one per item.
const ITEM_IMAGE = "/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAoHBwgHBgoICAgLCgoLDhgQDg0NDh0VFhEYIx8lJCIfIiEmKzcvJik0KSEiMEExNDk7Pj4+JS5ESUM8SDc9Pjv/2wBDAQoLCw4NDhwQEBw7KCIoOzs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozv/wAARCABAAEADASIAAhEBAxEB/8QAHwAAAQUBAQEBAQEAAAAAAAAAAAECAwQFBgcICQoL/8QAtRAAAgEDAwIEAwUFBAQAAAF9AQIDAAQRBRIhMUEGE1FhByJxFDKBkaEII0KxwRVS0fAkM2JyggkKFhcYGRolJicoKSo0NTY3ODk6Q0RFRkdISUpTVFVWV1hZWmNkZWZnaGlqc3R1dnd4eXqDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uHi4+Tl5ufo6erx8vP09fb3+Pn6/8QAHwEAAwEBAQEBAQEBAQAAAAAAAAECAwQFBgcICQoL/8QAtREAAgECBAQDBAcFBAQAAQJ3AAECAxEEBSExBhJBUQdhcRMiMoEIFEKRobHBCSMzUvAVYnLRChYkNOEl8RcYGRomJygpKjU2Nzg5OkNERUZHSElKU1RVVldYWVpjZGVmZ2hpanN0dXZ3eHl6goOEhYaHiImKkpOUlZaXmJmaoqOkpaanqKmqsrO0tba3uLm6wsPExcbHyMnK0tPU1dbX2Nna4uPk5ebn6Onq8vP09fb3+Pn6/9oADAMBAAIRAxEAPwDySjrQBk4FdnpFpZ+F57V76BLnWLgb0gcZW1TGQWHdz2HatKlTkskrt7I0p03N2Myz8IXJtVvdWuodJtXGVa5PzuP9lByalKeCbX5Wm1W/YdWRUiX8M5NXtYig1O736xuiuZhlbuIkjPoyE4/LFZbeCNdEhC2yNH1WUzIiuD0I3EVpWwOIg/30t/5dv8/62OqpSlRfKoX/ABJhH4Ku/lWbVLBj0Z1WVfxxg1Bf+E7mG1a+025h1SyXlpbY5ZB/tJ1FSQ+Dr6AvPquLa0i5aSN1kLey7Sefc8CtvRJWsW+1aVClnErAZxveUEgHcx7ewwKdPAYiUXOnLRfzf1f9CqVCVbSUbfgcFRXTanZ2mv6ZLrmmQrBc2/8Ax/2idBn/AJaoP7p7jtXM1nSqKouzW67HDOHKzoPCttDD9r128jElvpiBkRukkx4Rfz5P0qFL21kP9p3s9y+qPdrIwKjY0Z6nOc1avT9k+H+mwrwb27lmk9wgCr/M03w9aHV9b0972eadEdFIMZZQq9FLEj0xXKvecqjfW3yXT5u9zbVcsV6/NnZ2fh+81/UY9PtkQSwRq080nKxen4n0o8R+F7jRFeYajDfrEwWfZw8JPTcMng/1FdJ8NNUt/tep2k8ii7uJhMuTgyDuB9PT3rm9Y03WNCv/ABFPrFwwsLky/ZEaTIleR1bcq9eFUZPsK+qji8RTxEaTemnzvu/62O6tiKjr26FjQfBcur28bzapDZS3EZeGArud0/vEZGB/TmszV7G68PRXthdxqs1sglDJ92ROxX8cfr6Vt+HtP1fWPGelazYzu2jJHHJIok+WGRYfLKleoY49Ohq343urPUfGVnZIyyCKB4bnbzw+cqfoOfxrCrjMRUdSEnpZv0t/VvxFRr1XUcb7p/I8r0OW80CS01wxq1lNI0EilwfMXA3qR1xg1B4l0tNI1ye2hO63bEsDf3o2GV/Q1VvIoY0UQnKg9pg4/LAI6Vs+JD9o8PeHbxvvm1eFj67HIH6GvntY1oyf2rr9V92pwLWm121C/H2r4f6XOnP2O6mhk9t2GH9axLW/ltJUmjOZYiDCzciMg5yB0zWz4UuYLhLvw/eSCODUlAjkbpHMPuH6HofrWLPp91bag+nywOLlJPLMeOd2cYqqSSlKlLvf5P8A4NwnqlNen3HSWl4NX866gzDcRAPLGT8vJxlD25PTt61IJZbq6RbqI3LDnZO2QQPUk9KnstPi0DT5bKeSGS/um/feWd3lIoyEz65649BVjQZbWGa4SWa2imkACvdk7dnO4Kex6fhX0DxFbC5bOrNc1tEn2emvW36Hqxc/Zpz3M2G7khnaK0LWpdtu2NioHPTirWmahp9tdX0citcXEMbKSWKKTkKQMcnqcnimXrW8usSXMRiPzZLwjEZbuVHp/wDXqKXSkn1iLW4pIo7KQiSdQ2Cj4+Zdv+0c4xxyfSqrzr1sPSny2jJK8f0fW3QUnJJNK+uvoQa7Z2d9p8moWsC29xb7fNRGJWRCcbhkkggkfn7UzxSPsuj+H9ObiSKzMzj0MjEj9MVq6Fp8d7Hdy3TeVp8ajz5D0CBgxH14x9SK5XXtVfWtZuL9l2LI2I0/uIOFH4ACvGxqpvGuFL4Ya+ja2/M5cVGNNXWnN/X+RngkHI4Ndno2qWmvXli1/KlvrFm6+VcucLcqOiuezDsfzrjKKzrUVUW9n0ZxU6jgzs9S077DqCQXFywu1cFwVwoz79TwetUdRSHy/wB3KHww5Ix3qtZeLL2C2WzvYodStV+7FdLkp/usPmH51O+reGbgZm0e/iP92G9yv/jymvUp5vVhTcKlNt909/OztY9F4mnNO2l+5O6Q/ZmVZwrbemO3ertho/2+0d1uSlmjL500uESMDnOe/wBBzWZ/wkWj2gzYaAHfs97cNLj/AICMCszVNe1LWSovLgtGn3IUASNPoo4qMVmdfEwcKcOS/VvX5JfqweKpx1WrNbxL4lgubVNF0dTHpsRyzkYa4Ydz7egrmKKK8+lSjSjyx/4d92edUqSqS5pH/9k=";

/** Closed unless BILLING_TRIAL_ENABLED=true (turned on first in the sandbox preview). */
export const trialEnabled = () => process.env.BILLING_TRIAL_ENABLED === "true";

const spDate = (ms: number) => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(ms);
/** The first charge date: the 8th day (7 full free days). */
export const trialChargeDate = (nowMs = Date.now()) => spDate(nowMs + TRIAL_DAYS * 86_400_000);

/** One trial per CPF/CNPJ, without storing the document: keyed HMAC only. */
function docHmac(doc: string) {
  const key = process.env.BILLING_TRIAL_HMAC_KEY || process.env.ASAAS_WEBHOOK_TOKEN;
  if (!key) throw new Error("Trial key missing.");
  return createHmac("sha256", key).update("myryra-trial:" + doc).digest("hex");
}

export type TrialStatus = { eligible: boolean; reason?: "used" | "paid" | "disabled"; trial?: { planId: PaidPlan; chargeOn: string; active: boolean; canceled: boolean } };

/** Whether this person can start a trial, and the state of the one they have. */
export async function trialStatus(userId: string): Promise<TrialStatus> {
  if (!trialEnabled()) return { eligible: false, reason: "disabled" };
  const admin = createSupabaseAdmin();
  const [{ data: trial }, { count: paid }] = await Promise.all([
    admin.from("myryra_billing_trials").select("plan_id,trial_ends_on,asaas_subscription_id").eq("user_id", userId).maybeSingle(),
    admin.from("billing_payment_activations").select("payment_id", { count: "exact", head: true }).eq("user_id", userId),
  ]);
  if (trial?.asaas_subscription_id) {
    const { data: link } = await admin.from("asaas_subscription_links").select("canceled_at").eq("asaas_subscription_id", trial.asaas_subscription_id).maybeSingle();
    const chargeOn = new Date(Date.parse(trial.trial_ends_on + "T12:00:00Z") + 86_400_000).toISOString().slice(0, 10);
    return { eligible: false, reason: "used", trial: { planId: trial.plan_id as PaidPlan, chargeOn, active: chargeOn >= spDate(Date.now()), canceled: Boolean(link?.canceled_at) } };
  }
  if ((paid ?? 0) > 0) return { eligible: false, reason: "paid" };
  return { eligible: true };
}

/**
 * Starts the trial: reserves it (one per person and per document), then opens an Asaas Checkout
 * (card only, recurring) whose first charge is on the 8th day. Returns the Asaas page link.
 */
export async function startTrial(input: { userId: string; email: string; name: string; cpfCnpj: string; plan: PaidPlan; cycle: BillingCycle }): Promise<{ link: string }> {
  const status = await trialStatus(input.userId);
  if (!status.eligible) throw Object.assign(new Error("Teste indisponível."), { code: status.reason === "paid" ? "ALREADY_PAID" : "TRIAL_USED" });
  const admin = createSupabaseAdmin();
  const { data: current } = await admin.from("billing_subscriptions").select("status,current_period_end").eq("user_id", input.userId).maybeSingle();
  if (current?.status === "active" && current.current_period_end && Date.parse(current.current_period_end) > Date.now())
    throw Object.assign(new Error("Você já tem um plano ativo."), { code: "ALREADY_ACTIVE" });

  // Customer (one per user), shared with the regular checkout.
  let { data: customer } = await admin.from("asaas_customer_links").select("asaas_customer_id").eq("user_id", input.userId).maybeSingle();
  if (!customer) {
    const remote = await asaasApi("POST", "/customers", { name: input.name, email: input.email, cpfCnpj: input.cpfCnpj, externalReference: input.userId, notificationDisabled: false }) as { id?: unknown };
    if (typeof remote.id !== "string" || !/^cus_[A-Za-z0-9_-]+$/.test(remote.id)) throw new Error("Cadastro no Asaas sem identificador válido.");
    const { error } = await admin.from("asaas_customer_links").insert({ user_id: input.userId, asaas_customer_id: remote.id });
    if (error) throw new Error("Cliente criado no Asaas, mas o vínculo local falhou: requer recuperação.");
    customer = { asaas_customer_id: remote.id };
  }

  const chargeOn = trialChargeDate();
  const lastFreeDay = new Date(Date.parse(chargeOn + "T12:00:00Z") - 86_400_000).toISOString().slice(0, 10);
  // Reserve: unique per user and per document. A reservation that never got a subscription can be retried.
  const hmac = docHmac(input.cpfCnpj);
  const { data: other } = await admin.from("myryra_billing_trials").select("user_id").eq("doc_hmac", hmac).maybeSingle();
  if (other && other.user_id !== input.userId) throw Object.assign(new Error("Teste já usado com este CPF/CNPJ."), { code: "TRIAL_USED" });
  const { error: reserveError } = await admin.from("myryra_billing_trials").upsert({
    user_id: input.userId, doc_hmac: hmac, plan_id: input.plan, cycle: input.cycle, asaas_customer_id: customer.asaas_customer_id, trial_ends_on: lastFreeDay, checkout_id: null,
  }, { onConflict: "user_id" });
  if (reserveError) throw Object.assign(new Error("Teste já usado."), { code: "TRIAL_USED" });

  const plan = BILLING_PLANS[input.plan];
  const checkout = await asaasApi("POST", "/checkouts", {
    customer: customer.asaas_customer_id,
    billingTypes: ["CREDIT_CARD"],
    chargeTypes: ["RECURRENT"],
    minutesToExpire: 60,
    externalReference: input.userId,
    callback: { successUrl: SITE + "/planos?teste=ok#minha-assinatura", cancelUrl: SITE + "/planos?teste=cancelado", expiredUrl: SITE + "/planos?teste=expirado" },
    items: [{ name: `MYRYRA ${plan.name}`.slice(0, 30), description: `${TRIAL_DAYS} dias grátis; depois ${input.cycle === "YEARLY" ? "cobrança anual" : "cobrança mensal"}. Cancele quando quiser.`.slice(0, 150), quantity: 1, value: planPriceCents(input.plan, input.cycle) / 100, imageBase64: ITEM_IMAGE }],
    subscription: { cycle: input.cycle, nextDueDate: chargeOn },
  }) as { id?: unknown; link?: unknown };
  if (typeof checkout.id !== "string" || typeof checkout.link !== "string" || !/^https:\/\/([a-z0-9-]+\.)*asaas\.com\//.test(checkout.link))
    throw new Error("Checkout do Asaas sem link válido.");
  await admin.from("myryra_billing_trials").update({ checkout_id: checkout.id.slice(0, 80) }).eq("user_id", input.userId);
  return { link: checkout.link };
}

type RemoteSub = { id?: unknown; customer?: unknown; status?: unknown; cycle?: unknown; billingType?: unknown; nextDueDate?: unknown; value?: unknown; deleted?: unknown };

/**
 * Links the subscription the checkout created (re-read from Asaas, never trusting a webhook payload)
 * and grants access until the end of the trial. Called by the webhook and when the person comes back.
 */
export async function linkTrialSubscription(userId: string): Promise<boolean> {
  if (!trialEnabled()) return false;
  const admin = createSupabaseAdmin();
  const { data: trial } = await admin.from("myryra_billing_trials").select("plan_id,cycle,asaas_customer_id,trial_ends_on,asaas_subscription_id").eq("user_id", userId).maybeSingle();
  if (!trial) return false;
  if (trial.asaas_subscription_id) return true;
  const list = await asaasApi("GET", `/subscriptions?customer=${encodeURIComponent(trial.asaas_customer_id)}&limit=10`) as { data?: RemoteSub[] };
  const chargeOn = new Date(Date.parse(trial.trial_ends_on + "T12:00:00Z") + 86_400_000).toISOString().slice(0, 10);
  const expected = planPriceCents(trial.plan_id as PaidPlan, trial.cycle as BillingCycle) / 100;
  const { data: known } = await admin.from("asaas_subscription_links").select("asaas_subscription_id").eq("user_id", userId);
  const taken = new Set((known ?? []).map(k => k.asaas_subscription_id as string));
  const sub = (list.data ?? []).find(s => typeof s.id === "string" && /^sub_[A-Za-z0-9_-]+$/.test(s.id) && !taken.has(s.id)
    && s.customer === trial.asaas_customer_id && s.status === "ACTIVE" && s.deleted !== true && s.billingType === "CREDIT_CARD"
    && s.cycle === trial.cycle && s.nextDueDate === chargeOn && Number(s.value) === expected);
  if (!sub) return false;
  const { error } = await admin.rpc("myryra_billing_start_trial", { p_user: userId, p_subscription_id: sub.id, p_customer_id: trial.asaas_customer_id, p_cycle: trial.cycle });
  if (error) throw new Error("Falha ao iniciar o teste.");
  return true;
}

/** Webhook side: find whose customer this is, then link (re-reading everything from Asaas). */
export async function linkTrialForCustomer(customerId: string): Promise<boolean> {
  if (!trialEnabled() || !/^cus_[A-Za-z0-9_-]+$/.test(customerId)) return false;
  const { data } = await createSupabaseAdmin().from("myryra_billing_trials").select("user_id").eq("asaas_customer_id", customerId).is("asaas_subscription_id", null).maybeSingle();
  return data ? linkTrialSubscription(data.user_id as string) : false;
}
