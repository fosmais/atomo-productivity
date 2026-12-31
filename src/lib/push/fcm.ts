import "server-only";
import { createPrivateKey, sign } from "node:crypto";
import type { AppTarget } from "@/lib/push/app-device";

/**
 * Sends notices to the MYRYRA Android app through Firebase Cloud Messaging (HTTP v1), with node:crypto only.
 * FIREBASE_SERVICE_ACCOUNT: the whole JSON of the service account key (server only, never NEXT_PUBLIC).
 */
type Account = { project_id: string; client_email: string; private_key: string };
const EXPERIENCE = "@myryras-team/myryra";
const TOKEN_URL = "https://oauth2.googleapis.com/token";

export function fcmAccount(raw = process.env.FIREBASE_SERVICE_ACCOUNT): Account | null {
  try {
    const a = JSON.parse(raw ?? "") as Partial<Account>;
    return a.project_id && /^[a-z0-9-]{4,40}$/.test(a.project_id) && a.client_email && a.private_key?.includes("PRIVATE KEY") ? a as Account : null;
  } catch { return null; }
}
export const fcmConfigured = () => fcmAccount() !== null;

const b64u = (s: string) => Buffer.from(s).toString("base64url");
/** Google OAuth assertion (RS256). Exported for tests. */
export function assertion(a: Account, nowSec: number) {
  const head = `${b64u(JSON.stringify({ alg: "RS256", typ: "JWT" }))}.${b64u(JSON.stringify({ iss: a.client_email, scope: "https://www.googleapis.com/auth/firebase.messaging", aud: TOKEN_URL, iat: nowSec, exp: nowSec + 3600 }))}`;
  return `${head}.${sign("sha256", Buffer.from(head), createPrivateKey(a.private_key)).toString("base64url")}`;
}

let cached: { key: string; token: string; until: number } | null = null;
async function accessToken(a: Account): Promise<string> {
  if (cached && cached.key === a.client_email && cached.until > Date.now()) return cached.token;
  const res = await fetch(TOKEN_URL, { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion: assertion(a, Math.floor(Date.now() / 1000)) }), signal: AbortSignal.timeout(8000) });
  const j = await res.json().catch(() => ({})) as { access_token?: string; expires_in?: number };
  if (!res.ok || !j.access_token) throw new Error(`fcm_auth_${res.status}`);
  cached = { key: a.client_email, token: j.access_token, until: Date.now() + Math.max(60, (j.expires_in ?? 3600) - 300) * 1000 };
  return cached.token;
}

/** Data-only message: the app itself draws the notice, so the tap knows which page to open. Exported for tests. */
export function fcmMessage(target: AppTarget, m: { title: string; body: string; url?: string; tag?: string }, ttlSeconds: number) {
  return { message: {
    [target.kind]: target.id,
    data: { channelId: "avisos", title: m.title.slice(0, 80), message: m.body.slice(0, 240), body: JSON.stringify({ url: m.url ?? "/hoje" }), ...(m.tag ? { tag: m.tag } : {}), scopeKey: EXPERIENCE, experienceId: EXPERIENCE },
    android: { priority: "HIGH", ttl: `${ttlSeconds}s` },
  } };
}

/** "gone" only when Google says this installation no longer exists. A problem in our own key throws: it never removes a phone. */
export async function sendFcm(target: AppTarget, m: { title: string; body: string; url?: string; tag?: string }, ttlSeconds: number) {
  const a = fcmAccount();
  if (!a) throw new Error("fcm not configured");
  const res = await fetch(`https://fcm.googleapis.com/v1/projects/${a.project_id}/messages:send`, { method: "POST",
    headers: { Authorization: `Bearer ${await accessToken(a)}`, "Content-Type": "application/json" }, body: JSON.stringify(fcmMessage(target, m, ttlSeconds)), signal: AbortSignal.timeout(8000) });
  if (res.ok) return { ok: true, status: res.status, gone: false };
  const j = await res.json().catch(() => ({})) as { error?: { details?: { errorCode?: string }[] } };
  const code = j.error?.details?.find(d => d.errorCode)?.errorCode ?? "";
  if (code === "UNREGISTERED" || code === "SENDER_ID_MISMATCH") return { ok: false, status: res.status, gone: true };
  if (res.status === 401) cached = null;
  console.error("[push] fcm_failed", { status: res.status, code });
  throw new Error(`fcm_${res.status}`);
}
