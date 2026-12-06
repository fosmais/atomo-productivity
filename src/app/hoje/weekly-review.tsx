"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

type Week = { proved: number; lessons: number; reviews: number; pending: number; activeJourneys: number };

/** "Revisão de domingo": a weekly ritual shown from Saturday to Monday. */
export default function WeeklyReview() {
  const [week, setWeek] = useState<Week | null>(null);
  useEffect(() => {
    let alive = true;
    fetch("/api/mika/week", { cache: "no-store" }).then(r => r.ok ? r.json() : null).then(j => { if (alive && j) setWeek(j); }).catch(() => { /* optional */ });
    return () => { alive = false; };
  }, []);
  if (!week || !week.activeJourneys) return null;
  const headline = week.proved > 0
    ? `Esta semana você provou ${week.proved} ${week.proved === 1 ? "missão" : "missões"}. 💜`
    : "Semana nova, recomeço sem culpa. 💜";
  return (
    <section aria-labelledby="week-title" className="rounded-2xl border border-emerald-300/40 bg-emerald-500/10 p-5">
      <p className="text-xs font-bold uppercase tracking-[.2em] text-emerald-200">Revisão da semana</p>
      <h2 id="week-title" className="mt-1 text-lg font-bold">{headline}</h2>
      <ul className="mt-3 grid grid-cols-3 gap-2 text-center text-sm">
        <li className="rounded-xl bg-white/[0.05] p-3"><strong className="block text-xl">{week.proved}</strong><span className="text-xs text-slate-300">missões provadas</span></li>
        <li className="rounded-xl bg-white/[0.05] p-3"><strong className="block text-xl">{week.lessons}</strong><span className="text-xs text-slate-300">aulas</span></li>
        <li className="rounded-xl bg-white/[0.05] p-3"><strong className="block text-xl">{week.reviews}</strong><span className="text-xs text-slate-300">revisões</span></li>
      </ul>
      <p className="mt-3 text-sm text-emerald-50/90">{week.pending > 0 ? `Faltam ${week.pending} missões nas suas jornadas. Quer que a MIKA monte a próxima semana na sua agenda?` : "Todas as missões em dia! Que tal um novo sonho?"}</p>
      <Link href={week.pending > 0 ? "/journey#journey-tools" : "/journey#journey-create"} className="mt-3 inline-flex min-h-11 items-center rounded-xl bg-emerald-500 px-4 text-sm font-semibold text-emerald-950 hover:bg-emerald-400">{week.pending > 0 ? "Montar minha próxima semana" : "Começar um novo sonho"}</Link>
    </section>
  );
}
