"use client";

import { useEffect, useState } from "react";
import { isNativeAndroidShell } from "@/lib/android-app";

type State = "loading" | "unsupported" | "ios-install" | "off" | "on" | "denied" | "unconfigured";
const VAPID = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY ?? "";

function keyBytes(b64url: string): Uint8Array<ArrayBuffer> {
  const b64 = (b64url + "=".repeat((4 - (b64url.length % 4)) % 4)).replace(/-/g, "+").replace(/_/g, "/");
  const raw = atob(b64);
  const out = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}
function detect(): State {
  if (!VAPID) return "unconfigured";
  const ios = /iphone|ipad|ipod/i.test(navigator.userAgent);
  const standalone = window.matchMedia?.("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
  if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) return ios && !standalone ? "ios-install" : "unsupported";
  if (Notification.permission === "denied") return "denied";
  return "off";
}
async function currentSubscription() {
  const reg = await navigator.serviceWorker.getRegistration("/");
  return reg ? reg.pushManager.getSubscription() : null;
}

/** "Avisos no celular": subscribes this device to MIKA notices (works with the app closed). */
export default function PushToggle({ compact = false }: { compact?: boolean }) {
  const [state, setState] = useState<State>("loading");
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");
  useEffect(() => {
    let alive = true;
    const s = detect();
    if (s !== "off") { queueMicrotask(() => { if (alive) setState(s); }); return () => { alive = false; }; }
    currentSubscription().then(sub => { if (alive) setState(sub ? "on" : "off"); }).catch(() => { if (alive) setState("off"); });
    return () => { alive = false; };
  }, []);

  async function enable() {
    setBusy(true); setNote("");
    try {
      const reg = await navigator.serviceWorker.register("/sw.js", { scope: "/" });
      const permission = await Notification.requestPermission();
      if (permission !== "granted") { setState(permission === "denied" ? "denied" : "off"); return; }
      await navigator.serviceWorker.ready;
      const sub = (await reg.pushManager.getSubscription()) ?? await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(VAPID) });
      const res = await fetch("/api/push/subscribe", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(sub.toJSON()) });
      if (!res.ok) { const j = await res.json().catch(() => ({})); setNote(j.error || "Não foi possível ativar agora."); return; }
      setState("on"); setNote("Pronto! Envie um teste para conferir.");
    } catch { setNote("Não foi possível ativar neste navegador."); } finally { setBusy(false); }
  }
  async function disable() {
    setBusy(true); setNote("");
    try {
      const sub = await currentSubscription();
      await fetch("/api/push/subscribe", { method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ endpoint: sub?.endpoint ?? null }) });
      await sub?.unsubscribe();
      setState("off");
    } catch { setNote("Não foi possível desativar agora."); } finally { setBusy(false); }
  }
  async function test() {
    setBusy(true); setNote("");
    try {
      const res = await fetch("/api/push/test", { method: "POST" });
      const j = await res.json().catch(() => ({}));
      setNote(res.ok ? (j.delivered ? "Teste enviado. Deve chegar em segundos." : "Não chegou a nenhum aparelho. Desative e ative de novo.") : (j.error || "Teste indisponível."));
    } catch { setNote("Teste indisponível."); } finally { setBusy(false); }
  }

  if (state === "loading" || state === "unconfigured") return null;
  const btn = "min-h-10 rounded-lg border px-3 text-xs font-semibold disabled:opacity-50";
  return (
    <div className={compact ? "" : "mt-4 rounded-xl border border-white/10 bg-white/[0.03] p-3"}>
      {state === "off" && <button type="button" disabled={busy} onClick={() => void enable()} className={`${btn} border-sky-300/50 text-sky-100 hover:bg-sky-400/10`}>🔔 Ativar avisos no celular</button>}
      {state === "on" && <div className="flex flex-wrap items-center gap-2 text-xs"><span className="text-emerald-200">🔔 Avisos ativos neste aparelho, mesmo com o app fechado.</span><button type="button" disabled={busy} onClick={() => void test()} className={`${btn} border-white/20 text-slate-100`}>Enviar teste</button><button type="button" disabled={busy} onClick={() => void disable()} className="text-xs text-slate-400 underline">Desativar</button></div>}
      {state === "denied" && <p className="text-xs text-amber-200">Os avisos estão bloqueados neste navegador. Libere em Configurações do site → Notificações e recarregue.</p>}
      {state === "ios-install" && <p className="text-xs text-slate-300">No iPhone: toque em <strong>Compartilhar → Adicionar à Tela de Início</strong>, abra a MYRYRA por lá e ative os avisos.</p>}
      {state === "unsupported" && <p className="text-xs text-slate-400">{isNativeAndroidShell() ? "No app Android, os avisos com o app fechado chegam pelo Telegram da MIKA por enquanto." : "Este navegador não recebe avisos com o app fechado. No celular, use o Chrome (Android) ou adicione à Tela de Início (iPhone)."}</p>}
      {note && <p role="status" className="mt-2 text-xs text-slate-300">{note}</p>}
    </div>
  );
}
