"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import QuickTripActions from "@/components/quick-trip-actions";
import PushToggle from "@/components/push-toggle";

type Departure = { id: string; title: string; startsAt: string; location: string; leaveAt: string; travel: number; margin: number; estimated: boolean; checklist: string[] };
type Prep = { id: string; title: string; startsAt: string; location: string | null; checklist: string[] };
type Upcoming = { id: string; title: string; startsAt: string; location: string | null };
type Data = { departures: Departure[]; prepare: Prep[]; upcoming?: Upcoming[]; weather: { place: string; advice: string[] } | null; hasCity: boolean; hasTravel: boolean };

const hhmm = (iso: string) => new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo", hour: "2-digit", minute: "2-digit" }).format(new Date(iso));
const enc = encodeURIComponent;


/** "Concierge do dia": weather, when to leave, what to bring, tomorrow's preparation. */
export default function ConciergeDay() {
  const [data, setData] = useState<Data | null>(null);
  useEffect(() => {
    let alive = true;
    fetch("/api/mika/concierge-day", { cache: "no-store" }).then(r => r.ok ? r.json() : null).then(j => { if (alive && j) setData(j); }).catch(() => {});
    return () => { alive = false; };
  }, []);

  if (!data) return null;
  const empty = !data.weather && !data.departures.length && !data.prepare.length && !data.upcoming?.length;
  return (
    <section aria-labelledby="concierge-day-title" className="rounded-2xl border border-sky-300/30 bg-sky-400/[0.06] p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="concierge-day-title" className="text-lg font-bold">🛎️ Concierge do dia</h2>
      </div>

      {data.weather && <ul className="mt-3 space-y-1 text-sm">{data.weather.advice.map(a => <li key={a}>{a}</li>)}<li className="text-xs text-slate-400">Previsão para {data.weather.place} (Open-Meteo)</li></ul>}

      {data.departures.map(d => (
        <article key={d.id} className="mt-4 rounded-xl border border-white/10 bg-[#0b1124] p-4">
          <p className="text-xs uppercase tracking-[.15em] text-sky-200">Hoje · {hhmm(d.startsAt)}</p>
          <h3 className="mt-1 font-semibold">{d.title}</h3>
          <p className="mt-1 text-sm"><strong className="text-sky-100">Saia às {hhmm(d.leaveAt)}</strong> <span className="text-slate-400">({d.travel} min de trajeto{d.estimated ? " estimado" : ""} + {d.margin} min de folga)</span></p>
          {d.checklist.length > 0 && <p className="mt-2 text-xs text-slate-300">Leve: {d.checklist.join(" · ")}</p>}
          <QuickTripActions title={d.title} location={d.location} />
          <a href={`https://wa.me/?text=${enc(`Oi! Estou a caminho de "${d.title}", mas vou atrasar uns 15 minutos. Desculpe!`)}`} target="_blank" rel="noopener noreferrer" className="mt-2 inline-block text-xs text-amber-200 underline">⏰ Vou atrasar: avisar no WhatsApp</a>
        </article>
      ))}

      {data.prepare.map(p => (
        <article key={p.id} className="mt-4 rounded-xl border border-violet-400/25 bg-violet-500/[0.06] p-4">
          <p className="text-xs uppercase tracking-[.15em] text-violet-200">Amanhã · {hhmm(p.startsAt)}</p>
          <h3 className="mt-1 font-semibold">Prepare-se: {p.title}</h3>
          <ul className="mt-2 space-y-1 text-sm">{p.checklist.map(i => <li key={i}>☐ {i}</li>)}</ul>
          <a href={`https://wa.me/?text=${enc(`Olá! Confirmo minha presença em "${p.title}" amanhã às ${hhmm(p.startsAt)}.`)}`} target="_blank" rel="noopener noreferrer" className="mt-3 inline-flex min-h-10 items-center rounded-lg border border-emerald-400/50 px-3 text-xs font-semibold text-emerald-100 hover:bg-emerald-500/10">💬 Confirmar presença</a>
        </article>
      ))}

      {data.upcoming && data.upcoming.length > 0 && (
        <div className="mt-4">
          <div className="flex items-baseline justify-between"><h3 className="text-sm font-semibold">📅 Próximos compromissos</h3><Link href="/dashboard#vyra-calendar" className="text-xs text-sky-200 underline">Ver agenda</Link></div>
          <ul className="mt-2 divide-y divide-white/5 rounded-xl border border-white/10 bg-[#0b1124]">
            {data.upcoming.map(u => (
              <li key={u.id} className="flex items-center gap-3 px-3 py-2.5 text-sm">
                <span className="w-24 shrink-0 text-xs capitalize text-sky-200">{new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo", weekday: "short", day: "2-digit", month: "2-digit" }).format(new Date(u.startsAt))} · {hhmm(u.startsAt)}</span>
                <span className="min-w-0 flex-1 line-clamp-2">{u.title}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
      {empty && <p className="mt-2 text-sm text-slate-300">Nenhum compromisso com endereço hoje. Quando tiver, a MIKA mostra aqui a hora de sair e o que levar.</p>}
      <PushToggle />
      {(!data.hasCity || !data.hasTravel) && <p className="mt-3 text-xs text-slate-400">{!data.hasCity ? "Diga sua cidade para ver o tempo do dia. " : ""}{!data.hasTravel ? "Informe quanto tempo costuma levar para a hora de sair ficar mais precisa. " : ""}<Link href="/meus-gostos" className="text-sky-200 underline">Ajustar em Meus gostos</Link></p>}
    </section>
  );
}
