"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

/**
 * One small client layer on every planet page:
 * - reports browser errors and failing API calls (scrubbed) so they are fixed before anyone complains;
 * - when the daily MIKA limit is reached, explains it and shows what the paid plans add (never inside the Android app);
 * - after a good moment (mission done, trip planned), suggests inviting a friend.
 */
const FLAG = "__myryraGrowth";
const day = () => new Date().toISOString().slice(0, 10);
const seen = (key: string, days: number) => { try { const v = localStorage.getItem(key); return v ? Date.now() - Number(v) < days * 86_400_000 : false; } catch { return false; } };
const mark = (key: string) => { try { localStorage.setItem(key, String(Date.now())); } catch { /* private mode */ } };

function report(payload: Record<string, unknown>) {
  const w = window as unknown as Record<string, number>;
  w.__myryraErrCount = (w.__myryraErrCount ?? 0) + 1;
  if (w.__myryraErrCount > 10) return;
  const body = JSON.stringify({ page: location.pathname, ...payload });
  if (!navigator.sendBeacon?.("/api/telemetry/client-error", new Blob([body], { type: "application/json" })))
    void fetch("/api/telemetry/client-error", { method: "POST", body, keepalive: true }).catch(() => undefined);
}

export default function GrowthLayer() {
  const [limit, setLimit] = useState<null | { android: boolean; plan: string }>(null);
  const [invite, setInvite] = useState<null | "mission" | "trip">(null);

  useEffect(() => {
    const w = window as unknown as Record<string, unknown>;
    if (w[FLAG]) return;
    w[FLAG] = true;
    const onError = (e: ErrorEvent) => report({ kind: "js", message: e.message });
    const onRejection = (e: PromiseRejectionEvent) => report({ kind: "promise", message: e.reason instanceof Error ? e.reason.message : String(e.reason) });
    window.addEventListener("error", onError);
    window.addEventListener("unhandledrejection", onRejection);

    const original = window.fetch.bind(window);
    window.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
      const res = await original(input, init);
      try {
        const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
        const sameApi = url.startsWith("/api/") || url.startsWith(`${location.origin}/api/`);
        if (sameApi && !url.includes("/api/telemetry/")) {
          if (res.status >= 500) report({ kind: "api", api: url, status: res.status });
          const retry = Number(res.headers.get("retry-after") ?? 0);
          if (res.status === 429 && retry > 120 && !seen(`myryra_limit_${day()}`, 1)) {
            mark(`myryra_limit_${day()}`);
            const android = /(?:^|;\s*)myryra_app=android(?:;|$)/.test(document.cookie);
            const me = await original("/api/billing/me", { cache: "no-store" }).then(r => r.ok ? r.json() : null).catch(() => null);
            setLimit({ android, plan: typeof me?.planId === "string" ? me.planId : "free" });
          }
        }
      } catch { /* never break the page */ }
      return res;
    };

    const onCelebrate = (e: Event) => {
      const reason = (e as CustomEvent<string>).detail === "trip" ? "trip" : "mission";
      if (seen("myryra_invite_nudge", 3)) return;
      mark("myryra_invite_nudge");
      setTimeout(() => setInvite(reason), 1500);
    };
    window.addEventListener("myryra:celebrate", onCelebrate);
    return () => {
      window.removeEventListener("error", onError);
      window.removeEventListener("unhandledrejection", onRejection);
      window.removeEventListener("myryra:celebrate", onCelebrate);
      window.fetch = original;
      w[FLAG] = false;
    };
  }, []);

  if (limit) {
    const premium = limit.plan === "premium";
    return (
      <aside role="dialog" aria-labelledby="limit-title" className="fixed inset-x-3 bottom-[calc(5.5rem+env(safe-area-inset-bottom))] z-50 mx-auto max-w-md rounded-2xl border border-violet-300/40 bg-[#160f33] p-4 shadow-2xl shadow-black/60 lg:bottom-6">
        <h2 id="limit-title" className="font-semibold">Você usou todas as conversas de hoje com a MIKA 💜</h2>
        {limit.android || premium ? (
          <p className="mt-1 text-sm text-slate-300">Amanhã as conversas voltam. Enquanto isso, sua agenda, tarefas e jornadas continuam funcionando normalmente.</p>
        ) : (
          <>
            <p className="mt-1 text-sm text-slate-300">No plano {limit.plan === "pro" ? "Pro" : "grátis"} são {limit.plan === "pro" ? "100" : "10"} por dia. {limit.plan === "pro" ? "O Premium" : "O Pro"} libera {limit.plan === "pro" ? "250 conversas, jornadas ilimitadas e insights avançados" : "100 conversas por dia, 5 jornadas, briefing diário e o piloto automático da agenda"}.</p>
            <Link href="/planos" onClick={() => setLimit(null)} className="mt-3 inline-flex min-h-11 items-center rounded-xl bg-violet-500 px-4 text-sm font-semibold hover:bg-violet-400">Ver planos</Link>
          </>
        )}
        <button type="button" onClick={() => setLimit(null)} className="mt-3 block text-xs text-slate-400 underline">Agora não</button>
      </aside>
    );
  }
  if (invite) {
    return (
      <aside role="status" className="fixed inset-x-3 bottom-[calc(5.5rem+env(safe-area-inset-bottom))] z-50 mx-auto max-w-md rounded-2xl border border-fuchsia-300/40 bg-[#1d0f2e] p-4 shadow-2xl shadow-black/60 lg:bottom-6">
        <p className="font-semibold">{invite === "trip" ? "Viagem organizada! ✈️" : "Missão cumprida! 🎯"} Quem mais merece isso?</p>
        <p className="mt-1 text-sm text-slate-300">Convide um amigo: quando ele fizer a primeira missão, você ganha 1 mês do Pro.</p>
        <div className="mt-3 flex gap-2">
          <Link href="/convidar" onClick={() => setInvite(null)} className="inline-flex min-h-11 items-center rounded-xl bg-fuchsia-500 px-4 text-sm font-semibold text-white hover:bg-fuchsia-400">🎁 Convidar</Link>
          <button type="button" onClick={() => setInvite(null)} className="min-h-11 rounded-xl border border-white/15 px-4 text-sm">Depois</button>
        </div>
      </aside>
    );
  }
  return null;
}
