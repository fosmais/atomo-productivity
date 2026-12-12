"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Shelf, ShelfCard, ShortcutRow, type Shortcut } from "@/components/shelf";
import PushToggle from "@/components/push-toggle";
import QuickTripActions from "@/components/quick-trip-actions";
import WhatsAppConnect from "@/components/whatsapp-connect";
import BestTimeCard from "./best-time-card";
import DreamPiggy from "./dream-piggy";
import MomentumCard from "./momentum-card";
import { DREAMS } from "@/lib/dreams/catalog";
import CompanionEntry from "@/components/companion-entry";
import GoodMorning, { morningScript } from "./good-morning";

type Today = { nextMissions: { journeyId: string; journeyTitle: string; title: string }[]; lessonsToday: { id: string; topic: string; scheduledAt: string }[]; reviewsDue: number };
type Departure = { id: string; title: string; startsAt: string; location: string; leaveAt: string; travel: number; margin: number; estimated: boolean; checklist: string[] };
type Prep = { id: string; title: string; startsAt: string; location: string | null; checklist: string[] };
type Upcoming = { id: string; title: string; startsAt: string; location: string | null };
type Day = { departures: Departure[]; prepare: Prep[]; upcoming?: Upcoming[]; weather: { place: string; advice: string[] } | null; hasCity: boolean; hasTravel: boolean };
type Week = { proved: number; lessons: number; reviews: number; pending: number; activeJourneys: number };

const tz = "America/Sao_Paulo";
const hhmm = (iso: string) => new Intl.DateTimeFormat("pt-BR", { timeZone: tz, hour: "2-digit", minute: "2-digit" }).format(new Date(iso));
const dayLabel = (iso: string) => new Intl.DateTimeFormat("pt-BR", { timeZone: tz, weekday: "short", day: "2-digit", month: "2-digit" }).format(new Date(iso));
const enc = encodeURIComponent;
const get = <T,>(url: string) => fetch(url, { cache: "no-store" }).then(r => r.ok ? r.json() as Promise<T> : null).catch(() => null);

const SHORTCUTS: Shortcut[] = [
  { label: "Planeja", href: "/journey", icon: "◈" }, { label: "Ensina", href: "/mika-professora", icon: "✎" },
  { label: "Agenda", href: "/dashboard#vyra-calendar", icon: "📅" }, { label: "Tarefas", href: "/dashboard#vyra-tasks", icon: "✅" },
  { label: "Resolve", href: "/resolve", icon: "⚡" }, { label: "Viagem", href: "/resolve#ask-mika-title", icon: "✈️" }, { label: "Cofrinho", href: "#cofrinho", icon: "🐷" }, { label: "Decidir", href: "/resolve#decide-title", icon: "🤔" }, { label: "Passagem", href: "/resolve#preco-title", icon: "🎫" },
  { label: "Rotinas", href: "/rotinas", icon: "🤖" }, { label: "Meus gostos", href: "/meus-gostos", icon: "💜" }, { label: "Convidar", href: "/convidar", icon: "🎁" },
  { label: "Retrospectiva", href: "/retrospectiva", icon: "🏆" }, { label: "Planos", href: "/planos", icon: "💎" },
  { label: "No celular", href: "/dashboard#calendar-feed", icon: "📲" }, { label: "Conta", href: "/dashboard#vyra-settings", icon: "⚙️" },
];

/** Você, "formato Amazon": compact top, shortcut tiles, and sideways shelves instead of one long column. */
export default function HomeShelves({ firstName, hasJourneys }: { firstName: string; hasJourneys: boolean }) {
  const [today, setToday] = useState<Today | null>(null);
  const [day, setDay] = useState<Day | null>(null);
  const [week, setWeek] = useState<Week | null>(null);
  const [hello, setHello] = useState("Olá");
  const [steps, setSteps] = useState<{ mission: boolean; push: boolean; dismissed: boolean } | null>(null);
  useEffect(() => {
    let alive = true;
    const hour = Number(new Intl.DateTimeFormat("en-US", { hour: "numeric", hourCycle: "h23", timeZone: tz }).format(new Date()));
    queueMicrotask(() => { if (alive) setHello(hour < 12 ? "Bom dia" : hour < 18 ? "Boa tarde" : "Boa noite"); });
    void get<Today>("/api/mika/today").then(j => { if (alive && j) setToday(j); });
    void get<Day>("/api/mika/concierge-day").then(j => { if (alive && j) setDay(j); });
    if (hasJourneys) void get<Week>("/api/mika/week").then(j => { if (alive && j) { setWeek(j); if (j.proved > 0) { try { localStorage.setItem("myryra_first_mission", "1"); } catch { /* ignore */ } } } });
    const readSteps = () => {
      let mission = false, dismissed = false;
      try { mission = localStorage.getItem("myryra_first_mission") === "1"; dismissed = localStorage.getItem("myryra_onboarding_done") === "1"; } catch { /* ignore */ }
      const push = typeof Notification !== "undefined" && Notification.permission === "granted";
      if (alive) setSteps({ mission, push, dismissed });
    };
    queueMicrotask(readSteps);
    const onCelebrate = () => { try { localStorage.setItem("myryra_first_mission", "1"); } catch { /* ignore */ } readSteps(); };
    window.addEventListener("myryra:celebrate", onCelebrate);
    return () => { alive = false; window.removeEventListener("myryra:celebrate", onCelebrate); };
  }, [hasJourneys]);

  const openMika = () => window.dispatchEvent(new CustomEvent("myryra:open-mika", { detail: "" }));
  const nowCards = (day?.departures.length ?? 0) + (today?.lessonsToday.length ?? 0) + (today?.reviewsDue ? 1 : 0) + (today?.nextMissions.length ?? 0);

  return (
    <div className="space-y-6">
      <header className="rounded-2xl border border-violet-400/30 bg-[#140f2e] p-4">
        <div className="flex items-center gap-3">
          <img src="/myka-transparente.png" alt="" className="h-11 w-11 shrink-0 rounded-full bg-violet-500/15 object-contain" />
          <div className="min-w-0 flex-1">
            <h1 className="text-lg font-bold leading-tight">{hello}{firstName ? `, ${firstName}` : ""}!</h1>
            <p className="line-clamp-2 text-xs text-slate-300">{day?.weather?.advice[0] ?? "A MIKA organiza, ensina, planeja e resolve. Você no centro."}</p>
          </div>
          <GoodMorning script={morningScript({
          hello, firstName, weather: day?.weather?.advice[0],
          items: [
            ...(day?.departures ?? []).map(d => `${d.title} às ${hhmm(d.startsAt)}, saia às ${hhmm(d.leaveAt)}`),
            ...(today?.lessonsToday ?? []).map(l => `aula de ${l.topic} às ${hhmm(l.scheduledAt)}`),
            ...(today && today.reviewsDue > 0 ? [today.reviewsDue === 1 ? "uma revisão" : `${today.reviewsDue} revisões`] : []),
            ...(today?.nextMissions ?? []).slice(0, 2).map(m => `a missão ${m.title}`),
          ],
        })} />
        </div>
        <button type="button" onClick={openMika} className="mt-3 flex min-h-11 w-full items-center gap-2 rounded-xl border border-white/15 bg-white/[0.05] px-3 text-left text-sm text-slate-400 hover:border-violet-400/50">
          <span aria-hidden="true" className="text-violet-300">✦</span> Peça à MIKA: jantar, aula, tarefa, viagem...
        </button>
        <CompanionEntry />
      </header>

      {!hasJourneys && (
        <section aria-labelledby="first-minute" className="rounded-2xl border border-orange-300/40 bg-gradient-to-br from-orange-400/[0.12] to-fuchsia-500/[0.08] p-4">
          <p className="text-[11px] font-semibold uppercase tracking-[.2em] text-orange-200">Seu primeiro minuto</p>
          <h2 id="first-minute" className="mt-1 text-lg font-bold">Qual é o seu sonho?</h2>
          <p className="mt-1 text-sm text-orange-50/90">Toque em um: a MIKA monta o plano, a primeira missão cabe no seu dia de hoje{" "}e, se for um sonho de dinheiro, já cria o cofrinho.</p>
          <ul className="mt-3 grid grid-cols-2 gap-2">
            {DREAMS.map(d => (
              <li key={d.slug}><Link href={`/journey?dream=${d.slug}`} className="flex min-h-12 items-center gap-2 rounded-xl border border-white/15 bg-white/[0.06] px-3 text-sm font-semibold hover:border-orange-300/60 hover:bg-orange-400/10"><span aria-hidden="true" className="text-lg">{d.emoji}</span><span className="min-w-0 leading-tight">{d.label}</span></Link></li>
            ))}
          </ul>
          <Link href="/journey#journey-create" className="mt-3 inline-block text-xs text-orange-100 underline">Outro sonho? Escreva do seu jeito</Link>
        </section>
      )}

      {hasJourneys && <MomentumCard />}

      {hasJourneys && steps && !steps.dismissed && !(steps.mission && steps.push) && (() => {
        const items = [
          { done: hasJourneys, label: "Conte seu sonho para a MIKA", href: "/journey#journey-create", cta: "Começar" },
          { done: steps.mission, label: "Faça a primeira missão (10 minutos)", href: "/journey#journey-trail", cta: "Fazer agora" },
          { done: steps.push, label: "Ative os avisos para não esquecer", href: "#avisos", cta: "Ativar" },
        ];
        const doneCount = items.filter(i => i.done).length;
        return (
          <section aria-labelledby="start-title" className="rounded-2xl border border-orange-300/40 bg-orange-400/[0.08] p-4">
            <div className="flex items-baseline justify-between gap-2"><h2 id="start-title" className="font-bold">Seus primeiros passos</h2><span className="text-xs text-orange-100">{doneCount} de 3</span></div>
            <div className="mt-2 h-2 overflow-hidden rounded-full bg-white/10"><div className="h-full rounded-full bg-gradient-to-r from-orange-400 to-fuchsia-400" style={{ width: `${Math.max(6, doneCount * 33.4)}%` }} /></div>
            <ol className="mt-3 space-y-2">
              {items.map((i, n) => (
                <li key={i.label} className="flex items-center gap-3 text-sm">
                  <span aria-hidden="true" className={`grid h-7 w-7 shrink-0 place-items-center rounded-full text-xs font-bold ${i.done ? "bg-emerald-500 text-emerald-950" : "border border-white/20 text-slate-300"}`}>{i.done ? "✓" : n + 1}</span>
                  <span className={`min-w-0 flex-1 ${i.done ? "text-slate-400 line-through" : ""}`}>{i.label}</span>
                  {!i.done && (i.href.startsWith("#") ? <a href={i.href} className="shrink-0 rounded-lg bg-orange-500 px-3 py-1.5 text-xs font-semibold text-[#1a0d00]">{i.cta}</a> : <Link href={i.href} className="shrink-0 rounded-lg bg-orange-500 px-3 py-1.5 text-xs font-semibold text-[#1a0d00]">{i.cta}</Link>)}
                </li>
              ))}
            </ol>
            <button type="button" onClick={() => { try { localStorage.setItem("myryra_onboarding_done", "1"); } catch { /* ignore */ } setSteps({ ...steps, dismissed: true }); }} className="mt-3 text-xs text-slate-400 underline">Esconder</button>
          </section>
        );
      })()}

      <ShortcutRow items={SHORTCUTS} />

      {hasJourneys && <BestTimeCard />}


      {nowCards > 0 && (
        <Shelf title="Para hoje" href="/journey" hrefLabel="Jornadas">
          {day?.departures.map(d => (
            <ShelfCard key={d.id} tone="sky">
              <p className="text-[11px] uppercase tracking-wider text-sky-200">Hoje · {hhmm(d.startsAt)}</p>
              <h3 className="mt-1 line-clamp-2 font-semibold">{d.title}</h3>
              <p className="mt-1"><strong className="text-sky-100">Saia às {hhmm(d.leaveAt)}</strong></p>
              <p className="text-xs text-slate-400">{d.travel} min de trajeto + {d.margin} de folga</p>
              {d.checklist.length > 0 && <p className="mt-1 line-clamp-2 text-xs text-slate-300">Leve: {d.checklist.join(" · ")}</p>}
              <QuickTripActions title={d.title} location={d.location} />
              <a href={`https://wa.me/?text=${enc(`Oi! Estou a caminho de "${d.title}", mas vou atrasar uns 15 minutos. Desculpe!`)}`} target="_blank" rel="noopener noreferrer" className="mt-2 text-xs text-amber-200 underline">⏰ Vou atrasar</a>
            </ShelfCard>
          ))}
          {today?.lessonsToday.map(l => (
            <ShelfCard key={l.id} href="/mika-professora" tone="emerald">
              <p className="text-[11px] uppercase tracking-wider text-emerald-200">Aula · {hhmm(l.scheduledAt)}</p>
              <h3 className="mt-1 line-clamp-2 font-semibold">{l.topic}</h3>
              <span className="mt-auto pt-3 text-xs text-emerald-200">Começar →</span>
            </ShelfCard>
          ))}
          {today && today.reviewsDue > 0 && (
            <ShelfCard href="/mika-professora" tone="emerald">
              <p className="text-[11px] uppercase tracking-wider text-emerald-200">Revisão</p>
              <h3 className="mt-1 font-semibold">{today.reviewsDue === 1 ? "1 revisão para hoje" : `${today.reviewsDue} revisões para hoje`}</h3>
              <span className="mt-auto pt-3 text-xs text-emerald-200">Revisar →</span>
            </ShelfCard>
          )}
          {today?.nextMissions.map(m => (
            <ShelfCard key={m.journeyId} href="/journey#journey-trail">
              <p className="truncate text-[11px] uppercase tracking-wider text-violet-200">🎯 {m.journeyTitle}</p>
              <h3 className="mt-1 line-clamp-3 font-semibold">{m.title}</h3>
              <span className="mt-auto pt-3 text-xs text-violet-200">Fazer a missão →</span>
            </ShelfCard>
          ))}
        </Shelf>
      )}

      {day && day.prepare.length > 0 && (
        <Shelf title="Prepare-se para amanhã">
          {day.prepare.map(p => (
            <ShelfCard key={p.id} tone="violet">
              <p className="text-[11px] uppercase tracking-wider text-violet-200">Amanhã · {hhmm(p.startsAt)}</p>
              <h3 className="mt-1 line-clamp-2 font-semibold">{p.title}</h3>
              <ul className="mt-2 space-y-0.5 text-xs text-slate-300">{p.checklist.slice(0, 4).map(i => <li key={i}>☐ {i}</li>)}</ul>
              <a href={`https://wa.me/?text=${enc(`Olá! Confirmo minha presença em "${p.title}" amanhã às ${hhmm(p.startsAt)}.`)}`} target="_blank" rel="noopener noreferrer" className="mt-auto pt-3 text-xs font-semibold text-emerald-200">💬 Confirmar presença</a>
            </ShelfCard>
          ))}
        </Shelf>
      )}

      {day?.upcoming && day.upcoming.length > 0 && (
        <Shelf title="Próximos compromissos" href="/dashboard#vyra-calendar" hrefLabel="Agenda">
          {day.upcoming.map(u => (
            <ShelfCard key={u.id} href="/dashboard#vyra-calendar" tone="sky">
              <p className="text-[11px] capitalize text-sky-200">{dayLabel(u.startsAt)} · {hhmm(u.startsAt)}</p>
              <h3 className="mt-1 line-clamp-3 font-semibold">{u.title}</h3>
              {u.location && <p className="mt-1 truncate text-xs text-slate-400">{u.location}</p>}
            </ShelfCard>
          ))}
        </Shelf>
      )}

      <DreamPiggy />

      {week && week.activeJourneys > 0 && (
        <section aria-label="Sua semana" className="min-w-0">
          <div className="mb-2 flex items-baseline justify-between"><h2 className="text-base font-bold">Sua semana</h2><Link href="/retrospectiva" className="text-xs font-semibold text-violet-200">Retrospectiva</Link></div>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            {[["Missões provadas", `${week.proved}`], ["Faltam", `${week.pending} missões`], ["Aulas", `${week.lessons}`], ["Revisões", `${week.reviews}`]].map(([k, v]) => (
              <div key={k} className="rounded-xl border border-white/10 bg-white/[0.04] p-3"><p className="text-xs text-slate-400">{k}</p><p className="text-lg font-bold">{v}</p></div>
            ))}
          </div>
          {week.pending > 0 && <Link href="/journey#journey-tools" className="mt-3 inline-flex min-h-11 items-center rounded-xl bg-emerald-500 px-4 text-sm font-semibold text-emerald-950 hover:bg-emerald-400">Montar minha próxima semana</Link>}
        </section>
      )}

      <WhatsAppConnect />

      <section id="avisos" aria-label="Avisos" className="scroll-mt-24 rounded-2xl border border-white/10 bg-white/[0.03] p-4">
        <PushToggle compact />
        {day && (!day.hasCity || !day.hasTravel) && <p className="mt-2 text-xs text-slate-400">{!day.hasCity ? "Diga sua cidade para ver o tempo do dia. " : ""}{!day.hasTravel ? "Informe quanto tempo costuma levar para a hora de sair ficar mais precisa. " : ""}<Link href="/meus-gostos" className="text-sky-200 underline">Ajustar em Meus gostos</Link></p>}
      </section>
    </div>
  );
}
