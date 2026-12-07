"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

type Today = { nextMissions: { journeyId: string; journeyTitle: string; title: string }[]; lessonsToday: { id: string; topic: string; scheduledAt: string }[]; reviewsDue: number };

const time = (iso: string) => new Intl.DateTimeFormat("pt-BR", { hour: "2-digit", minute: "2-digit", timeZone: "America/Sao_Paulo" }).format(new Date(iso));
function greeting(hour: number) { return hour < 12 ? "Bom dia" : hour < 18 ? "Boa tarde" : "Boa noite"; }

/** "Seu dia com a MIKA": one glance at what matters today. */
export default function TodayBriefing({ firstName }: { firstName: string }) {
  const [today, setToday] = useState<Today | null>(null);
  const [hello, setHello] = useState("");
  useEffect(() => {
    let alive = true;
    fetch("/api/mika/today", { cache: "no-store" })
      .then(r => r.ok ? r.json() : null)
      .then(j => { if (!alive || !j) return; setToday(j); setHello(greeting(Number(new Intl.DateTimeFormat("en-US", { hour: "numeric", hourCycle: "h23", timeZone: "America/Sao_Paulo" }).format(new Date())))); })
      .catch(() => { /* The briefing is optional. */ });
    return () => { alive = false; };
  }, []);
  if (!today) return null;
  const items = today.nextMissions.length + today.lessonsToday.length + (today.reviewsDue > 0 ? 1 : 0);
  if (!items) return null;
  return (
    <section aria-labelledby="today-title" className="rounded-2xl border border-violet-400/25 bg-[#120f2a] p-4 sm:p-5">
      <h2 id="today-title" className="text-sm font-bold text-violet-100">☀️ {hello}{firstName ? `, ${firstName}` : ""}! Seu dia com a MIKA</h2>
      <ul className="mt-3 space-y-2 text-sm">
        {today.lessonsToday.map(l => <li key={l.id}><Link href="/mika-professora" className="flex items-center gap-3 rounded-xl bg-white/[0.04] p-3 hover:bg-white/[0.08]"><span aria-hidden="true">📚</span><span className="min-w-0 flex-1"><span className="block line-clamp-2 text-white">Aula: {l.topic}</span><span className="text-xs text-slate-400">Hoje às {time(l.scheduledAt)}</span></span><span aria-hidden="true" className="text-violet-300">→</span></Link></li>)}
        {today.reviewsDue > 0 && <li><Link href="/mika-professora" className="flex items-center gap-3 rounded-xl bg-white/[0.04] p-3 hover:bg-white/[0.08]"><span aria-hidden="true">🔁</span><span className="min-w-0 flex-1"><span className="block text-white">{today.reviewsDue === 1 ? "1 revisão rápida" : `${today.reviewsDue} revisões rápidas`}</span><span className="text-xs text-slate-400">Uns 5 minutos para fixar o que você aprendeu</span></span><span aria-hidden="true" className="text-violet-300">→</span></Link></li>}
        {today.nextMissions.map(m => <li key={m.journeyId}><a href="#journey-trail" className="flex items-center gap-3 rounded-xl bg-white/[0.04] p-3 hover:bg-white/[0.08]"><span aria-hidden="true">🎯</span><span className="min-w-0 flex-1"><span className="block line-clamp-2 text-white">{m.title}</span><span className="block truncate text-xs text-slate-400">{m.journeyTitle}</span></span><span aria-hidden="true" className="text-violet-300">↓</span></a></li>)}
      </ul>
    </section>
  );
}
