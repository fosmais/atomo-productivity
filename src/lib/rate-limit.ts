import { Ratelimit } from "@upstash/ratelimit";
import { Redis } from "@upstash/redis";
import { getUserEntitlements } from "@/lib/billing/entitlements";
import { createSupabaseAdmin } from "@/lib/supabase/admin";
import { hasUnlimitedAccess } from "@/lib/billing/owner-access";

const redisUrl = process.env.UPSTASH_REDIS_REST_URL;
const redisToken = process.env.UPSTASH_REDIS_REST_TOKEN;

const redis =
  redisUrl && redisToken
    ? new Redis({
        url: redisUrl,
        token: redisToken,
      })
    : null;

const minuteLimiter = redis
  ? new Ratelimit({
      redis,
      limiter: Ratelimit.slidingWindow(10, "1 m"),
      prefix: "vyra:concierge:minute",
      analytics: false,
    })
  : null;

const dailyLimiters = redis
  ? new Map(
      ([10, 100, 250] as const).map((limit) => [
        limit,
        new Ratelimit({
          redis,
          limiter: Ratelimit.fixedWindow(limit, "1 d"),
          prefix: "myryra:concierge:daily:v1",
          analytics: false,
        }),
      ])
    )
  : null;

export async function checkConciergeRateLimit(userId: string) {
  // Owner/team accounts (MYRYRA_OWNER_EMAILS) are never blocked by the daily quota.
  if (await hasUnlimitedAccess(userId)) return { allowed: true, reset: Date.now(), reason: null, dailyLimit: Number.MAX_SAFE_INTEGER };
  // When Redis is not configured, use an atomic, server-only Supabase quota.
  // Redis outages still fail closed to avoid switching quota stores mid-window.
  const billingEnabled = process.env.BILLING_ENTITLEMENTS_ENABLED === "true";
  const dailyLimit = billingEnabled ? (await getUserEntitlements(userId)).aiMessagesPerDay : 10;
  if (!minuteLimiter || !dailyLimiters) {
    const { data, error } = await createSupabaseAdmin().rpc("myka_check_usage", {
      p_user_id: userId,
      p_daily_limit: dailyLimit,
    });
    if (error || !data || typeof data.allowed !== "boolean" || typeof data.reset !== "number") {
      console.error("[MYKA] QUOTA ERROR", {
    code: error?.code ?? "INVALID_RESPONSE",
    dailyLimit,
    hasData: Boolean(data),
    allowedType: typeof data?.allowed,
    resetType: typeof data?.reset
});
      throw new Error("Rate limiting indisponível.");
    }
    return { allowed: data.allowed, reset: data.reset, reason: data.allowed ? null : (data.reset <= Date.now() + 65000 ? "minute" as const : "daily" as const), dailyLimit };
  }
  const dailyLimiter = dailyLimiters.get(dailyLimit);
  if (!dailyLimiter) throw new Error("Limite diário não configurado.");

  const minute = await minuteLimiter.limit(userId);

  if (!minute.success) {
    return {
      allowed: false,
      reset: minute.reset,
      reason: "minute" as const,
      dailyLimit,
    };
  }

  const daily = await dailyLimiter.limit(userId);

  if (!daily.success) {
    return {
      allowed: false,
      reset: daily.reset,
      reason: "daily" as const,
      dailyLimit,
    };
  }

  return {
    allowed: true,
    reset: Math.max(minute.reset, daily.reset),
    reason: null,
    dailyLimit,
  };
}

// MIKA's neural voice (text-to-speech): its own budget, so listening never eats chat messages.
const voiceMinute = redis ? new Ratelimit({ redis, limiter: Ratelimit.slidingWindow(15, "1 m"), prefix: "myryra:voice:minute", analytics: false }) : null;
const voiceDaily = redis ? new Ratelimit({ redis, limiter: Ratelimit.fixedWindow(150, "1 d"), prefix: "myryra:voice:daily:v1", analytics: false }) : null;

export async function checkVoiceRateLimit(userId: string): Promise<{ allowed: boolean }> {
  if (await hasUnlimitedAccess(userId)) return { allowed: true };
  if (!voiceMinute || !voiceDaily) return { allowed: true }; // no Redis (dev): text is capped by the route
  const [minute, daily] = await Promise.all([voiceMinute.limit(userId), voiceDaily.limit(userId)]);
  return { allowed: minute.success && daily.success };
}
