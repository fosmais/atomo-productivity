import "server-only";
import { createCipheriv, createECDH, createHmac, createPrivateKey, randomBytes, sign } from "node:crypto";
import { appTarget } from "@/lib/push/app-device";
import { sendFcm } from "@/lib/push/fcm";

/**
 * Minimal Web Push sender (RFC 8030 + RFC 8291 aes128gcm + RFC 8292 VAPID) using node:crypto only.
 * Keys: NEXT_PUBLIC_VAPID_PUBLIC_KEY (65-byte uncompressed P-256, base64url) and VAPID_PRIVATE_KEY (32-byte d, base64url).
 */
/** p256dh/auth are null for the MYRYRA Android app, whose address goes through Firebase. */
export type PushSubscription = { endpoint: string; p256dh: string | null; auth: string | null };
export type PushResult = { ok: boolean; status: number; gone: boolean };

const b64u = (buf: Buffer) => buf.toString("base64url");
const fromB64u = (s: string) => Buffer.from(s, "base64url");
const hmac = (key: Buffer, data: Buffer) => createHmac("sha256", key).update(data).digest();

/** RFC 8291 payload encryption. Exported for tests. */
export function encryptPayload(payload: Buffer, uaPublic: Buffer, authSecret: Buffer, opts?: { salt?: Buffer; ecdh?: ReturnType<typeof createECDH> }) {
  if (uaPublic.length !== 65 || uaPublic[0] !== 4) throw new Error("invalid p256dh");
  if (authSecret.length !== 16) throw new Error("invalid auth");
  const ecdh = opts?.ecdh ?? createECDH("prime256v1");
  if (!opts?.ecdh) ecdh.generateKeys();
  const asPublic = ecdh.getPublicKey();
  const ecdhSecret = ecdh.computeSecret(uaPublic);
  const prkKey = hmac(authSecret, ecdhSecret);
  const keyInfo = Buffer.concat([Buffer.from("WebPush: info\0"), uaPublic, asPublic, Buffer.from([1])]);
  const ikm = hmac(prkKey, keyInfo);
  const salt = opts?.salt ?? randomBytes(16);
  const prk = hmac(salt, ikm);
  const cek = hmac(prk, Buffer.from("Content-Encoding: aes128gcm\0\x01", "binary")).subarray(0, 16);
  const nonce = hmac(prk, Buffer.from("Content-Encoding: nonce\0\x01", "binary")).subarray(0, 12);
  const cipher = createCipheriv("aes-128-gcm", cek, nonce);
  const body = Buffer.concat([cipher.update(Buffer.concat([payload, Buffer.from([2])])), cipher.final(), cipher.getAuthTag()]);
  const rs = Buffer.alloc(4); rs.writeUInt32BE(4096);
  return Buffer.concat([salt, rs, Buffer.from([asPublic.length]), asPublic, body]);
}

/** RFC 8292 VAPID JWT (ES256). Exported for tests. */
export function vapidJwt(audience: string, subject: string, publicKey: string, privateKey: string, nowSec: number) {
  const pub = fromB64u(publicKey);
  if (pub.length !== 65) throw new Error("invalid VAPID public key");
  const key = createPrivateKey({ key: { kty: "EC", crv: "P-256", d: privateKey, x: b64u(pub.subarray(1, 33)), y: b64u(pub.subarray(33, 65)) }, format: "jwk" });
  const header = b64u(Buffer.from(JSON.stringify({ typ: "JWT", alg: "ES256" })));
  const claims = b64u(Buffer.from(JSON.stringify({ aud: audience, exp: nowSec + 12 * 3600, sub: subject })));
  const signature = sign("sha256", Buffer.from(`${header}.${claims}`), { key, dsaEncoding: "ieee-p1363" });
  return `${header}.${claims}.${b64u(signature)}`;
}

/** Only well-known push services are contacted (no arbitrary URLs from clients). */
export function isAllowedEndpoint(endpoint: string): boolean {
  try {
    const u = new URL(endpoint);
    return u.protocol === "https:" && /(^|\.)(fcm\.googleapis\.com|push\.services\.mozilla\.com|notify\.windows\.com|push\.apple\.com|web\.push\.apple\.com)$/.test(u.hostname);
  } catch { return false; }
}

export function pushConfigured(): boolean {
  return Boolean(process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY);
}

export async function sendPush(sub: PushSubscription, message: { title: string; body: string; url?: string; tag?: string }, ttlSeconds = 1800): Promise<PushResult> {
  const app = appTarget(sub.endpoint);
  if (app) return sendFcm(app, message, ttlSeconds);
  const publicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY ?? "";
  const privateKey = process.env.VAPID_PRIVATE_KEY ?? "";
  if (!publicKey || !privateKey) throw new Error("push not configured");
  if (!isAllowedEndpoint(sub.endpoint) || !sub.p256dh || !sub.auth) return { ok: false, status: 400, gone: true };
  const payload = Buffer.from(JSON.stringify({ title: message.title.slice(0, 80), body: message.body.slice(0, 240), url: message.url ?? "/hoje", tag: message.tag }));
  const body = encryptPayload(payload, fromB64u(sub.p256dh), fromB64u(sub.auth));
  const jwt = vapidJwt(new URL(sub.endpoint).origin, "mailto:support@myryra.com", publicKey, privateKey, Math.floor(Date.now() / 1000));
  const res = await fetch(sub.endpoint, {
    method: "POST",
    headers: { "Content-Encoding": "aes128gcm", "Content-Type": "application/octet-stream", TTL: String(ttlSeconds), Urgency: "high", Authorization: `vapid t=${jwt}, k=${publicKey}` },
    body: new Uint8Array(body),
    signal: AbortSignal.timeout(8000),
  });
  return { ok: res.status >= 200 && res.status < 300, status: res.status, gone: res.status === 404 || res.status === 410 };
}
