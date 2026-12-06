"use client";

import { useEffect, useState } from "react";

type Cohort = { cohort_week: string; signups: number; first_dream: number; first_mission: number; returned_d7: number; subscribed: number };
const pct = (n: number, d: number) => d ? Math.round((n / d) * 100) + "%" : "—";

/** Product funnel by weekly signup cohort (aggregated, no personal data). */
export default function FunnelPanel() {
  const [rows, setRows] = useState<Cohort[] | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    let alive = true;
    fetch("/api/admin/funnel", { cache: "no-store" }).then(async r => {
      const j = await r.json();
      if (!alive) return;
      if (!r.ok) setError(j.error || "Funil indisponível."); else setRows(j.cohorts);
    }).catch(() => { if (alive) setError("Funil indisponível."); });
    return () => { alive = false; };
  }, []);
  const total = (rows ?? []).reduce((a, r) => ({ s: a.s + r.signups, d: a.d + r.first_dream, m: a.m + r.first_mission, w: a.w + r.returned_d7, p: a.p + r.subscribed }), { s: 0, d: 0, m: 0, w: 0, p: 0 });
  return (
    <section aria-labelledby="funnel-title" className="rounded-2xl border border-violet-400/30 bg-[#120f2a] p-5 text-white">
      <h2 id="funnel-title" className="text-lg font-semibold">📊 Funil (últimas 8 semanas)</h2>
      <p className="mt-1 text-xs text-slate-400">Somente totais por semana de cadastro. "Voltou em 7 dias" = entrou de novo 7 ou mais dias após o cadastro.</p>
      {error && <p role="alert" className="mt-3 text-sm text-rose-200">{error}</p>}
      {!rows && !error && <p className="mt-3 text-sm text-slate-400">Carregando...</p>}
      {rows && <>
        <div className="mt-4 grid grid-cols-2 gap-2 text-center text-sm sm:grid-cols-5">
          {[["Cadastros", total.s, ""], ["1º sonho", total.d, pct(total.d, total.s)], ["1ª missão", total.m, pct(total.m, total.s)], ["Voltou em 7 dias", total.w, pct(total.w, total.s)], ["Assinou", total.p, pct(total.p, total.s)]].map(([label, n, p]) => (
            <div key={String(label)} className="rounded-xl bg-white/[0.05] p-3"><strong className="block text-xl">{n}</strong><span className="block text-xs text-slate-300">{label}</span>{p && <span className="text-xs text-violet-200">{p}</span>}</div>
          ))}
        </div>
        <div className="mt-4 overflow-x-auto"><table className="w-full min-w-[520px] text-left text-sm">
          <thead className="text-xs text-slate-400"><tr><th className="py-2">Semana</th><th>Cadastros</th><th>1º sonho</th><th>1ª missão</th><th>Voltou 7d</th><th>Assinou</th></tr></thead>
          <tbody>{rows.map(r => <tr key={r.cohort_week} className="border-t border-white/5"><td className="py-2">{r.cohort_week.split("-").reverse().join("/")}</td><td>{r.signups}</td><td>{r.first_dream} <span className="text-xs text-slate-400">{pct(r.first_dream, r.signups)}</span></td><td>{r.first_mission} <span className="text-xs text-slate-400">{pct(r.first_mission, r.signups)}</span></td><td>{r.returned_d7} <span className="text-xs text-slate-400">{pct(r.returned_d7, r.signups)}</span></td><td>{r.subscribed}</td></tr>)}</tbody>
        </table></div>
      </>}
    </section>
  );
}
