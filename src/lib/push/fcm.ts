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

/** Undoes common copy-and-paste damage: BOM, quotes around everything, missing braces, real line breaks inside the key, base64. */
function readJson(raw: string): unknown {
  const text = raw.replace(/^\uFEFF/, "").trim();
  const bare = text.replace(/^(["'`])([\s\S]*)\1$/, "$2").trim();
  const braces = (s: string) => `{${s.replace(/^\{|\}$/g, "")}}`;
  const tries = [text, bare, braces(text), braces(bare), bare.replace(/\\"/g, '"')];
  if (/^[A-Za-z0-9+/=\s]+$/.test(bare)) tries.push(Buffer.from(bare, "base64").toString("utf8"));
  for (const t of tries) for (const candidate of [t, t.replace(/"(?:[^"\\]|\\.)*"/g, q => q.replace(/\r?\n/g, "\\n"))]) {
    try {
      const v = JSON.parse(candidate) as unknown;
      if (v && typeof v === "object") return v;
      if (typeof v === "string" && v.trim().startsWith("{")) return JSON.parse(v);
    } catch { /* next */ }
  }
  return null;
}

/** What was pasted instead of the file, as a kind and never as a value. */
function shapeOf(t: string): string {
  if (/^["']?AIza/.test(t)) return "api_key";
  if (/\.json["']?$/i.test(t)) return "file_name";
  if (/^["']?[^\s@{]+@[^\s@]+["']?$/.test(t)) return "email";
  if (/^["']?[0-9a-f]{40}["']?$/i.test(t)) return "key_id";
  if (/^["']?1?:?\d{6,}(:android:[0-9a-f]+)?["']?$/.test(t)) return "app_or_project_number";
  if (/^\s*(const|var|import|npm|admin)\b/.test(t)) return "code_sample";
  return t.length < 200 ? "short_text" : t.includes("{") ? "broken_file" : "long_text";
}

/** The account, or a short reason that never contains any part of the value. */
export function readFcmAccount(raw = process.env.FIREBASE_SERVICE_ACCOUNT): { account: Account } | { problem: string } {
  if (!raw?.trim()) return { problem: "empty" };
  const v = readJson(raw) as (Partial<Account> & { project_info?: unknown }) | null;
  if (!v) return { problem: raw.includes("PRIVATE KEY") ? "not_json_with_key" : `not_json_${shapeOf(raw.trim())}` };
  if (v.project_info) return { problem: "wrong_file_google_services" };
  if (typeof v.project_id !== "string" || !/^[a-z0-9-]{4,40}$/.test(v.project_id)) return { problem: "no_project_id" };
  if (typeof v.client_email !== "string" || !v.client_email.includes("@")) return { problem: "no_client_email" };
  if (typeof v.private_key !== "string") return { problem: "no_private_key" };
  const private_key = v.private_key.replace(/\\n/g, "\n");
  try { createPrivateKey(private_key); } catch { return { problem: "bad_private_key" }; }
  return { account: { project_id: v.project_id, client_email: v.client_email, private_key } };
}
let known: { raw: string | undefined; result: ReturnType<typeof readFcmAccount> } | null = null;
export function fcmAccount(raw = process.env.FIREBASE_SERVICE_ACCOUNT): Account | null {
  if (!known || known.raw !== raw) {
    known = { raw, result: readFcmAccount(raw) };
    if ("problem" in known.result) console.error("[push] fcm_key_unusable", { reason: known.result.problem });
  }
  return "account" in known.result ? known.result.account : null;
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
