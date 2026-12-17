import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { createSupabaseAdmin } from "@/lib/supabase/admin";

/**
 * Paddle Billing (Merchant of Record) for international customers, in USD.
 * Paddle charges, collects taxes and issues receipts; MYRYRA only reads subscription state.
 * The plan is granted only from Paddle's own API (never from the browser or the raw webhook body).
 */
export type PaddlePlan = "pro" | "premium";
export type PaddleCycle = "MONTHLY" | "YEARLY";

/** Display prices (USD). Keep equal to the prices created in Paddle; the checkout shows Paddle's final amount. */
export const PADDLE_USD_CENTS: Record<PaddlePlan, Record<PaddleCycle, number>> = {
  pro: { MONTHLY: 799, YEARLY: 7990 },
  premium: { MONTHLY: 1299, YEARLY: 12990 },
};

const PRICE_ENV: Record<PaddlePlan, Record<PaddleCycle, string>> = {
  pro: { MONTHLY: "PADDLE_PRICE_PRO_MONTHLY", YEARLY: "PADDLE_PRICE_PRO_YEARLY" },
  premium: { MONTHLY: "PADDLE_PRICE_PREMIUM_MONTHLY", YEARLY: "PADDLE_PRICE_PREMIUM_YEARLY" },
};
const priceIdPattern = /^pri_[a-z0-9]{20,40}$/;

/** Env values pasted in a dashboard often carry spaces, quotes or a line break: normalise before checking. */
const env = (name: string) => (process.env[name] ?? "").trim().replace(/^["']|["']$/g, "").trim();
const apiKey = () => env("PADDLE_API_KEY");
const webhookSecret = () => env("PADDLE_NOTIFICATION_WEBHOOK_SECRET");

export function paddleEnvironment(): "sandbox" | "production" {
  const v = (process.env.PADDLE_ENV ?? process.env.NEXT_PUBLIC_PADDLE_ENV ?? "").trim().toLowerCase();
  return v === "production" || v === "live" ? "production" : "sandbox";
}

export function paddleWebhookSecret() { return webhookSecret(); }

export function paddleClientToken(): string | null {
  const t = env("PADDLE_CLIENT_TOKEN") || env("NEXT_PUBLIC_PADDLE_CLIENT_TOKEN");
  return /^(test|live)_[A-Za-z0-9_]{10,80}$/.test(t) ? t : null;
}

export function paddlePriceId(plan: PaddlePlan, cycle: PaddleCycle): string | null {
  const v = env(PRICE_ENV[plan][cycle]);
  return priceIdPattern.test(v) ? v : null;
}

/** Which plan/cycle a Paddle price belongs to (only our 4 configured prices count). */
export function planForPrice(priceId: string): { plan: PaddlePlan; cycle: PaddleCycle } | null {
  for (const plan of ["pro", "premium"] as const) for (const cycle of ["MONTHLY", "YEARLY"] as const)
    if (paddlePriceId(plan, cycle) === priceId) return { plan, cycle };
  return null;
}

/** All pieces needed to sell: API key, webhook secret, client token and the 4 prices. */
export function paddleChecks() {
  return {
    enabledFlag: /^(true|1|yes|on)$/i.test(env("PADDLE_CHECKOUT_ENABLED")),
    apiKey: /^pdl_(sdbx|live)_apikey_[A-Za-z0-9_]{20,}$/.test(apiKey()),
    webhookSecret: webhookSecret().length >= 16,
    clientToken: paddleClientToken() !== null,
    prices: (["pro", "premium"] as const).every(p => paddlePriceId(p, "MONTHLY") && paddlePriceId(p, "YEARLY")),
    environment: paddleEnvironment(),
    // Live key with sandbox environment (or the reverse) would call the wrong Paddle API.
    keyMatchesEnvironment: apiKey().startsWith(paddleEnvironment() === "production" ? "pdl_live_" : "pdl_sdbx_"),
  };
}

export function paddleReady(): boolean {
  const c = paddleChecks();
  return c.enabledFlag && c.apiKey && c.webhookSecret && c.clientToken && c.prices && c.keyMatchesEnvironment;
}

/** Paddle-Signature: "ts=<unix>;h1=<hex hmac-sha256 of `${ts}:${rawBody}`>". Rejects stale (>5 min) or forged calls. */
export function validPaddleSignature(header: string | null, rawBody: string, secret: string, nowMs: number): boolean {
  if (!header || !secret) return false;
  const parts = Object.fromEntries(header.split(";").map(p => p.split("=", 2).map(s => s.trim()) as [string, string]).filter(p => p.length === 2));
  const ts = parts.ts, h1s = header.split(";").map(p => p.trim()).filter(p => p.startsWith("h1=")).map(p => p.slice(3));
  if (!ts || !/^\d{9,11}$/.test(ts) || !h1s.length) return false;
  if (Math.abs(nowMs / 1000 - Number(ts)) > 300) return false;
  const expected = createHmac("sha256", secret).update(`${ts}:${rawBody}`).digest();
  return h1s.some(h => /^[0-9a-f]{64}$/i.test(h) && timingSafeEqual(Buffer.from(h, "hex"), expected));
}

async function paddleApi(method: "GET" | "POST", path: string, body?: unknown): Promise<unknown> {
  const base = paddleEnvironment() === "production" ? "https://api.paddle.com" : "https://sandbox-api.paddle.com";
  const res = await fetch(base + path, {
    method,
    headers: { Authorization: `Bearer ${apiKey()}`, "Content-Type": "application/json", "Paddle-Version": "1" },
    body: body === undefined ? undefined : JSON.stringify(body),
    signal: AbortSignal.timeout(10_000),
    cache: "no-store",
  });
  const json = await res.json().catch(() => null) as { data?: unknown; error?: { code?: string } } | null;
  if (!res.ok) throw new Error(`Paddle ${res.status} ${json?.error?.code ?? ""}`.trim());
  return json?.data;
}

type PaddleSubscription = {
  id: string;
  status: "active" | "trialing" | "past_due" | "paused" | "canceled";
  custom_data?: { user_id?: unknown } | null;
  items?: { price?: { id?: string } }[];
  current_billing_period?: { ends_at?: string } | null;
  scheduled_change?: { action?: string } | null;
  canceled_at?: string | null;
};

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const GRACE_MS = 3 * 86_400_000; // same grace as Asaas: a late renewal does not cut access on the same day

/** Map Paddle's subscription to our billing row. Pure, so it can be tested. */
export function mapPaddleSubscription(s: PaddleSubscription, nowMs: number) {
  const priceId = s.items?.find(i => typeof i.price?.id === "string")?.price?.id ?? "";
  const plan = planForPrice(priceId);
  const userId = typeof s.custom_data?.user_id === "string" && uuid.test(s.custom_data.user_id) ? s.custom_data.user_id : null;
  if (!plan || !userId || !/^sub_[a-z0-9]{20,40}$/.test(s.id)) return null;
  const endsAt = s.current_billing_period?.ends_at ? Date.parse(s.current_billing_period.ends_at) : NaN;
  const status = s.status === "paused" ? "inactive" : s.status;
  const paid = status === "active" || status === "trialing";
  const periodEnd = Number.isFinite(endsAt) ? new Date(endsAt + (paid ? GRACE_MS : 0)).toISOString()
    : status === "canceled" ? new Date(nowMs).toISOString() : null;
  return {
    userId,
    row: {
      user_id: userId,
      plan_id: plan.plan,
      status,
      provider: "paddle",
      provider_subscription_id: s.id,
      current_period_end: periodEnd,
      cancel_at_period_end: s.scheduled_change?.action === "cancel" || status === "canceled",
      updated_at: new Date(nowMs).toISOString(),
    },
  };
}

/** Re-read a subscription from Paddle and store it. Never downgrades an active plan paid through another provider. */
export async function syncPaddleSubscription(subscriptionId: string): Promise<"saved" | "ignored"> {
  if (!/^sub_[a-z0-9]{20,40}$/.test(subscriptionId)) return "ignored";
  const sub = await paddleApi("GET", `/subscriptions/${subscriptionId}`) as PaddleSubscription;
  if (!sub || sub.id !== subscriptionId) return "ignored";
  const mapped = mapPaddleSubscription(sub, Date.now());
  if (!mapped) return "ignored";
  const admin = createSupabaseAdmin();
  const { data: user } = await admin.auth.admin.getUserById(mapped.userId);
  if (!user?.user) return "ignored";
  const { data: current } = await admin.from("billing_subscriptions").select("provider,provider_subscription_id,status,current_period_end").eq("user_id", mapped.userId).maybeSingle();
  const otherActive = current && current.provider !== "paddle" && (current.status === "active" || current.status === "trialing")
    && current.current_period_end && Date.parse(current.current_period_end) > Date.now();
  const paddleActive = mapped.row.status === "active" || mapped.row.status === "trialing";
  if (otherActive && !paddleActive) return "ignored";
  // An older Paddle subscription must not overwrite a newer one of the same person.
  if (current?.provider === "paddle" && current.provider_subscription_id !== subscriptionId && !paddleActive) return "ignored";
  const { error } = await admin.from("billing_subscriptions").upsert(mapped.row, { onConflict: "user_id" });
  if (error) throw new Error("Falha ao salvar a assinatura Paddle.");
  return "saved";
}

/** Cancel at the end of the paid period (access continues until then). */
export async function cancelPaddleSubscription(subscriptionId: string): Promise<void> {
  if (!/^sub_[a-z0-9]{20,40}$/.test(subscriptionId)) throw new Error("Assinatura inválida.");
  await paddleApi("POST", `/subscriptions/${subscriptionId}/cancel`, { effective_from: "next_billing_period" });
  await syncPaddleSubscription(subscriptionId);
}
