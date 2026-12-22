import { isNativeAndroidShell } from "@/lib/android-app";

/** This device's MIKA notices, seen from the browser. "on" means the SERVER can reach it, not only that the browser allowed it. */
export type DeviceState = "unsupported" | "ios-install" | "off" | "on" | "denied" | "unconfigured";
const VAPID = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY ?? "";
const OWNER = "myryra_push_owner"; // account that turned notices on here; removed when the person turns them off

const remember = (owner: string | null) => { try { if (owner) localStorage.setItem(OWNER, owner); else localStorage.removeItem(OWNER); } catch { /* private mode */ } };
const remembered = () => { try { return localStorage.getItem(OWNER); } catch { return null; } };

export function keyBytes(b64url: string): Uint8Array<ArrayBuffer> {
  const b64 = (b64url + "=".repeat((4 - (b64url.length % 4)) % 4)).replace(/-/g, "+").replace(/_/g, "/");
  const raw = atob(b64);
  const out = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

/** What this browser allows, before asking the server. */
export function browserState(): Exclude<DeviceState, "on"> {
  if (isNativeAndroidShell()) return "unsupported";
  if (!VAPID) return "unconfigured";
  const ios = /iphone|ipad|ipod/i.test(navigator.userAgent);
  const standalone = window.matchMedia?.("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
  if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) return ios && !standalone ? "ios-install" : "unsupported";
  return Notification.permission === "denied" ? "denied" : "off";
}

/** Outcome only (no personal data), in the runtime logs as "[push]": shows why people do not turn notices on. */
export function reportPush(outcome: string) {
  try { navigator.sendBeacon?.("/api/telemetry/client-error", new Blob([JSON.stringify({ kind: "push", page: location.pathname, message: outcome })], { type: "application/json" })); } catch { /* never break the page */ }
}

async function localSubscription() {
  const reg = await navigator.serviceWorker.getRegistration("/");
  return reg ? reg.pushManager.getSubscription() : null;
}
const post = (body: unknown) => fetch("/api/push/subscribe", { method: "POST", headers: { "Content-Type": "application/json" }, cache: "no-store", body: JSON.stringify(body) });

/** Always a brand-new subscription: a dropped one is dead even though the browser still returns it. */
async function subscribeFresh(): Promise<{ ok: true } | { ok: false; error: string }> {
  await navigator.serviceWorker.register("/sw.js", { scope: "/" });
  const reg = await navigator.serviceWorker.ready;
  await (await reg.pushManager.getSubscription())?.unsubscribe();
  const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(VAPID) });
  const res = await post(sub.toJSON());
  const j = await res.json().catch(() => ({})) as { owner?: string; error?: string };
  if (!res.ok) { await sub.unsubscribe().catch(() => false); return { ok: false, error: j.error || "Não foi possível ativar agora." }; }
  remember(j.owner ?? null);
  return { ok: true };
}

let healing: Promise<DeviceState> | null = null;
/** Real state of this device. If the server dropped a device this same account had turned on, it is quietly turned on again. */
export function deviceState(): Promise<DeviceState> {
  healing ??= check().finally(() => { healing = null; });
  return healing;
}
async function check(): Promise<DeviceState> {
  const state = browserState();
  if (state !== "off" || Notification.permission !== "granted") return state;
  const sub = await localSubscription().catch(() => null);
  const res = await post({ check: true, endpoint: sub?.endpoint ?? null }).catch(() => null);
  if (!res?.ok) return sub ? "on" : "off"; // offline or signed out: keep what the browser says
  const j = await res.json().catch(() => ({})) as { known?: boolean; owner?: string };
  if (j.known) { remember(j.owner ?? null); return "on"; }
  if (!j.owner || remembered() !== j.owner) return "off"; // never turns notices on for an account that did not ask
  const again = await subscribeFresh().catch(() => ({ ok: false as const, error: "" }));
  reportPush(again.ok ? "healed" : "heal_failed");
  return again.ok ? "on" : "off";
}

/** Must be called from a tap (browsers require it for the permission question). */
export async function enableDevice(): Promise<{ state: DeviceState; error?: string }> {
  try {
    const permission = await Notification.requestPermission();
    if (permission !== "granted") { reportPush(permission === "denied" ? "denied" : "dismissed"); return { state: permission === "denied" ? "denied" : "off" }; }
    const r = await subscribeFresh();
    reportPush(r.ok ? "enabled" : "save_failed");
    return r.ok ? { state: "on" } : { state: "off", error: r.error };
  } catch (e) {
    reportPush(`failed:${e instanceof Error ? e.name : "unknown"}`);
    return { state: "off", error: "Não foi possível ativar neste navegador." };
  }
}

export async function disableDevice() {
  remember(null); // first: a deliberate "off" must never be healed back
  const sub = await localSubscription();
  await fetch("/api/push/subscribe", { method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ endpoint: sub?.endpoint ?? null }) });
  await sub?.unsubscribe();
}

/** Text for the person after a real test push. */
export async function sendTest(): Promise<string> {
  const res = await fetch("/api/push/test", { method: "POST" }).catch(() => null);
  const j = await res?.json().catch(() => ({})) as { delivered?: number; error?: string } | undefined;
  if (!res?.ok) return j?.error || "Teste indisponível.";
  return j?.delivered ? "Enviei um teste agora. Se não aparecer em 1 minuto, libere as notificações do navegador nos ajustes do celular." : "O teste não chegou. Desative e ative de novo.";
}
