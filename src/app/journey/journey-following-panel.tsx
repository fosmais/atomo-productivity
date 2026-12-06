"use client";

import { useEffect, useState } from "react";

type Followed = { id: string; display_name: string; journey_title: string | null; verified: number; completed: number; total: number; last_completed_at: string | null; idleDays?: number | null };

const DAY = 86_400_000;

// Dupla de meta (E4) — partner: people I follow, verified counters only.
export default function JourneyFollowingPanel() {
  const [items, setItems] = useState<Followed[]>([]);
  const [reload, setReload] = useState(0);

  useEffect(() => {
    let alive = true;
    fetch("/api/buddies", { cache: "no-store" }).then(r => (r.ok ? r.json() : null))
      .then(data => {
        if (!alive || !Array.isArray(data?.following)) return;
        const now = Date.now();
        setItems((data.following as Followed[]).map(f => ({ ...f, idleDays: f.last_completed_at ? Math.floor((now - Date.parse(f.last_completed_at)) / DAY) : null })));
      }).catch(() => {});
    return () => { alive = false; };
  }, [reload]);

  async function leave(id: string) {
    const response = await fetch(`/api/buddies/${encodeURIComponent(id)}`, { method: "DELETE", cache: "no-store" }).catch(() => null);
    if (response?.ok) setReload(n => n + 1);
  }

  if (items.length === 0) return null;
  return (
    <section aria-label="Pessoas que eu acompanho" className="mt-5 rounded-2xl border border-emerald-400/20 bg-white/5 p-4">
      <p className="text-sm font-semibold text-white">Pessoas que eu acompanho</p>
      <ul className="mt-3 space-y-2">
        {items.map(item => {
          const idleDays = item.idleDays ?? null;
          return (
            <li key={item.id} className="rounded-xl border border-white/10 bg-black/20 px-3 py-2 text-xs text-slate-200">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-semibold text-white">{item.display_name}{item.journey_title ? ` · ${item.journey_title}` : ""}</span>
                <button type="button" onClick={() => void leave(item.id)} className="text-[11px] text-slate-400 underline">Deixar de acompanhar</button>
              </div>
              <p className="mt-1">{item.verified} {item.verified === 1 ? "missão verificada" : "missões verificadas"} · {item.completed}/{item.total} concluídas</p>
              {idleDays !== null && idleDays >= 5 && <p className="mt-1 text-amber-200">Sem novas conclusões há {idleDays} dias. Que tal mandar um incentivo?</p>}
              {idleDays === null && <p className="mt-1 text-violet-200">Ainda sem conclusões. Um “bora começar?” pode ajudar.</p>}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
