"use client";

import { useEffect, useState } from "react";

/** Shows "Nova versão disponível" when the tab is running an older deployment than the server. */
export default function UpdateBanner() {
  const [outdated, setOutdated] = useState(false);
  useEffect(() => {
    const mine = document.documentElement.dataset.dplId ?? "";
    if (!mine) return;
    let stopped = false;
    async function check() {
      try {
        const r = await fetch("/api/version", { cache: "no-store" });
        const j = await r.json();
        if (!stopped && typeof j.id === "string" && j.id && j.id !== mine) setOutdated(true);
      } catch { /* offline: try later */ }
    }
    const onVisible = () => { if (document.visibilityState === "visible") void check(); };
    void check();
    const timer = window.setInterval(check, 5 * 60_000);
    document.addEventListener("visibilitychange", onVisible);
    return () => { stopped = true; window.clearInterval(timer); document.removeEventListener("visibilitychange", onVisible); };
  }, []);
  if (!outdated) return null;
  return (
    <div role="status" className="fixed inset-x-3 top-3 z-[70] mx-auto flex max-w-md items-center gap-3 rounded-2xl border border-violet-400/50 bg-[#15132e] p-3 text-sm text-white shadow-2xl">
      <span aria-hidden="true">✨</span>
      <span className="flex-1">Há uma nova versão da MYRYRA.</span>
      <button type="button" onClick={() => window.location.reload()} className="min-h-10 rounded-xl bg-violet-600 px-4 font-semibold hover:bg-violet-500">Atualizar</button>
    </div>
  );
}
