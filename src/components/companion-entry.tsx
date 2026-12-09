"use client";

import { useEffect, useState } from "react";

/** "Como você está hoje?" — a quiet entry to MIKA Companheira on Você, only for people in the pilot. */
export default function CompanionEntry() {
  const [on, setOn] = useState(false);
  useEffect(() => {
    let alive = true;
    fetch("/api/mika/companion", { cache: "no-store" }).then(r => r.ok ? r.json() : null).then(j => { if (alive && j?.available) setOn(true); }).catch(() => undefined);
    return () => { alive = false; };
  }, []);
  if (!on) return null;
  return (
    <button type="button" onClick={() => window.dispatchEvent(new Event("myryra:open-companion"))} className="mt-2 flex min-h-11 w-full items-center gap-3 rounded-xl border border-fuchsia-300/40 bg-gradient-to-r from-fuchsia-600/25 to-violet-600/25 px-3 py-2 text-left hover:from-fuchsia-600/35 hover:to-violet-600/35">
      <span aria-hidden="true" className="text-xl">💬</span>
      <span className="min-w-0 flex-1"><strong className="block text-sm text-white">Só conversar com a MIKA</strong><span className="block text-xs text-fuchsia-100/80">Como você está hoje? Por texto ou áudio 🎙️</span></span>
      <span aria-hidden="true" className="text-fuchsia-200">→</span>
    </button>
  );
}
