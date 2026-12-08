"use client";

import { useEffect, useState } from "react";

type Followed = { id: string; display_name: string; journey_title: string | null; verified: number; completed: number; total: number; last_completed_at: string | null; idleDays?: number | null };

const DAY = 86_400_000;

// Dupla de meta (E4) — partner: people I follow, verified counters only.
export default function JourneyFollowingPanel() {
  const [items, setItems] = useState<Followed[]>([]);
  const [reload, setReload] = useState(0);
  const [cheer, setCheer] = useState<Record<string, string>>({});
  async function sendCheer(id: string) {
    setCheer(c => ({ ...c, [id]: "Enviando..." }));
    const res = await fetch(`/api/buddies/${encodeURIComponent(id)}/cheer`, { method: "POST", cache: "no-store" }).catch(() => null);
    const out = res ? await res.json().catch(() => null) : null;
    setCheer(c => ({ ...c, [id]: out?.sent ? (out.delivered ? "Força enviada! 💜" : "Força registrada! Ela aparece quando a pessoa ativar os avisos.") : out?.reason ?? out?.error ?? "Não foi possível enviar agora." }));
  }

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
    <section id="journey-following" aria-label="Pessoas que eu acompanho" className="mt-5 scroll-mt-24 rounded-2xl border border-emerald-400/20 bg-white/5 p-4">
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
              <div className="mt-2 flex flex-wrap items-center gap-2">
                <button type="button" disabled={Boolean(cheer[item.id])} onClick={() => void sendCheer(item.id)} className="min-h-9 rounded-lg bg-emerald-500 px-3 text-[11px] font-semibold text-emerald-950 hover:bg-emerald-400 disabled:opacity-60">💪 Mandar uma força</button>
                {cheer[item.id] && <span role="status" className="text-[11px] text-emerald-200">{cheer[item.id]}</span>}
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
