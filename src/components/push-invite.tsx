"use client";

import { useEffect, useState } from "react";
import { T } from "@/components/i18n";
import PushToggle from "@/components/push-toggle";
import { hasNativePush, isNativeAndroidShell } from "@/lib/android-app";
import { deviceState, reportPush } from "@/lib/push/client";

const SEEN = "myryra_push_invite";
const WEEK = 7 * 86_400_000;
const recentlySeen = () => { try { return Date.now() - Number(localStorage.getItem(SEEN) ?? 0) < WEEK; } catch { return true; } };

/** Right after a commitment is saved: the moment a reminder makes sense. At most once a week, never when notices already arrive. */
export default function PushInvite() {
  const [show, setShow] = useState<null | "push" | "telegram">(null);
  useEffect(() => {
    let alive = true;
    void deviceState().catch(() => undefined); // heals a device the push service dropped
    const onSaved = async () => {
      // The MIKA chat already offers this inside its own card.
      if (document.getElementById("mika-help-desk") || recentlySeen()) return;
      const state = await deviceState().catch(() => "unconfigured" as const);
      if (state === "on" || state === "unconfigured") return;
      const tg = await fetch("/api/telegram/link", { cache: "no-store" }).then(r => r.ok ? r.json() : null).catch(() => null) as { available?: boolean; linked?: boolean } | null;
      if (tg?.linked || !alive) return;
      const android = isNativeAndroidShell() && !hasNativePush();
      if (android && !tg?.available) return;
      try { localStorage.setItem(SEEN, String(Date.now())); } catch { return; }
      reportPush(`invited:${state}`);
      setShow(android || (state === "unsupported" && tg?.available) ? "telegram" : "push");
    };
    window.addEventListener("myryra:event-saved", onSaved);
    return () => { alive = false; window.removeEventListener("myryra:event-saved", onSaved); };
  }, []);
  if (!show) return null;
  return (
    <aside role="status" className="fixed inset-x-3 bottom-[calc(5.5rem+env(safe-area-inset-bottom))] z-50 mx-auto max-w-md rounded-2xl border border-sky-300/40 bg-[#0d1830] p-4 text-white shadow-2xl shadow-black/60 lg:bottom-6">
      <p className="font-semibold">🔔 <T>{"Compromisso salvo. Quer que a MIKA te avise antes?"}</T></p>
      <p className="mb-3 mt-1 text-sm text-slate-300"><T>{"O aviso chega mesmo com o app fechado."}</T></p>
      {show === "push" ? <PushToggle compact /> : <a href="/hoje#telegram" onClick={() => setShow(null)} className="inline-flex min-h-11 items-center rounded-xl bg-sky-500 px-4 text-sm font-semibold text-slate-950"><T>{"Receber pelo Telegram"}</T></a>}
      <button type="button" onClick={() => setShow(null)} className="mt-3 block min-h-9 text-xs text-slate-300 underline"><T>{"Fechar"}</T></button>
    </aside>
  );
}
