"use client";

import { T } from "@/components/i18n";
import { mayReload } from "@/lib/update/when";
import { useEffect, useState } from "react";

/**
 * Tells when the open page is older than the server. `version` comes from the server layout: Next.js removes
 * <html data-dpl-id> as soon as it starts, so reading it there never worked. The app keeps one page open for days,
 * so coming back after a while reloads by itself, unless something is being written or a window is open.
 */
export default function UpdateBanner({ version }: { version: string }) {
  const [mine] = useState(version); // the version this page was opened with
  const [outdated, setOutdated] = useState(false);
  useEffect(() => {
    if (!mine) return;
    let stopped = false, hiddenAt = 0;
    async function check() {
      try {
        const j = await (await fetch("/api/version", { cache: "no-store" })).json() as { id?: unknown };
        const old = typeof j.id === "string" && j.id !== "" && j.id !== mine;
        if (!stopped && old) setOutdated(true);
        return old;
      } catch { return false; /* offline: try later */ }
    }
    const onVisible = async () => {
      if (document.visibilityState !== "visible") { hiddenAt = Date.now(); return; }
      const awayMs = hiddenAt ? Date.now() - hiddenAt : 0;
      const old = await check();
      if (stopped || document.visibilityState !== "visible") return;
      const typing = [...document.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>("input:not([type=hidden]):not([type=checkbox]):not([type=radio]),textarea")].some(f => f.value.trim() !== ""); // React keeps defaultValue equal to value, so any text counts
      if (mayReload({ outdated: old, awayMs, typing, busy: Boolean(document.querySelector("[role=dialog],dialog[open]")) })) window.location.reload();
    };
    void check();
    const timer = window.setInterval(() => void check(), 5 * 60_000);
    const listener = () => void onVisible();
    document.addEventListener("visibilitychange", listener);
    return () => { stopped = true; window.clearInterval(timer); document.removeEventListener("visibilitychange", listener); };
  }, [mine]);
  if (!outdated) return null;
  return (
    <div role="status" className="fixed inset-x-3 top-[calc(0.75rem+env(safe-area-inset-top))] z-[70] mx-auto flex max-w-md items-center gap-3 rounded-2xl border border-violet-400/50 bg-[#15132e] p-3 text-sm text-white shadow-2xl">
      <span aria-hidden="true">✨</span>
      <span className="flex-1"><T>{"Há uma nova versão da MYRYRA."}</T></span>
      <button type="button" onClick={() => window.location.reload()} className="min-h-10 rounded-xl bg-violet-600 px-4 font-semibold hover:bg-violet-500"><T>{"Atualizar"}</T></button>
    </div>
  );
}
