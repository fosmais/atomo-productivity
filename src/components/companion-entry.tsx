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
    <button type="button" onClick={() => window.dispatchEvent(new Event("myryra:open-companion"))} className="mt-2 text-left text-xs text-violet-200 underline-offset-2 hover:underline">
      💬 Ou só conversar: como você está hoje?
    </button>
  );
}
