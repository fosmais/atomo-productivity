"use client";

import { deviceState } from "@/lib/push/client";
import { T, useT } from "@/components/i18n";
import Link from "next/link";
import { useEffect, useState, type ReactNode } from "react";
import { peekDealDraft } from "@/lib/deals/draft";
import { Shelf, ShelfCard, ShortcutRow, type Shortcut } from "@/components/shelf";
import PushToggle from "@/components/push-toggle";
import QuickTripActions from "@/components/quick-trip-actions";
import WhatsAppConnect from "@/components/whatsapp-connect";
import TelegramConnect from "@/components/telegram-connect";
import BestTimeCard from "./best-time-card";
import DreamPiggy from "./dream-piggy";
import MomentumCard, { DayStrip, type MomentumData } from "./momentum-card";
import { DREAMS } from "@/lib/dreams/catalog";
import { stepTitle } from "@/lib/journey/step-title";
import { FIRST_DREAM_KEY, describeFirstDream, firstDreamHref } from "@/lib/dreams/first-dream";
import HouseCard from "./house-card";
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
const enc = encodeURIComponent;
const get = <R,>(url: string) => fetch(url, { cache: "no-store" }).then(r => r.ok ? r.json() as Promise<R> : null).catch(() => null);

// Tela enxuta (22/12/2026): só o que as pessoas usam fica à vista; o resto continua em "Ver mais".
const SHORTCUTS: Shortcut[] = [
  { label: "Combinado", href: "/combinado", icon: "🤝" }, { label: "Casa", href: "/casa", icon: "🏠" }, { label: "Sonhos", href: "/journey", icon: "✨" },
  { label: "Agenda", href: "/dashboard#vyra-calendar", icon: "📅" }, { label: "Tarefas", href: "/dashboard#vyra-tasks", icon: "✅" },
];
// Ensina and Resolve are in the bottom bar and "No celular" is in Organiza, so they aren't repeated here.
const MORE_SHORTCUTS: Shortcut[] = [
  { label: "Conta", href: "/dashboard#vyra-settings", icon: "⚙️" }, { label: "Planos", href: "/planos", icon: "💎" }, { label: "Painel da vida", href: "/journey#life-panel", icon: "◎" },
  { label: "Rotinas", href: "/rotinas", icon: "🤖" }, { label: "Convidar", href: "/convidar", icon: "🎁" },
];
/** Almost nobody used these: out of the menu, but whoever already has something there keeps the shortcut. */
export type OwnArea = "gostos" | "cofrinho" | "ideias";
const OWN_SHORTCUTS: Record<OwnArea, Shortcut> = {
  gostos: { label: "Meus gostos", href: "/meus-gostos", icon: "🍽️" }, cofrinho: { label: "Cofrinho", href: "#cofrinho", icon: "🐷" }, ideias: { label: "Ideias", href: "/ideias", icon: "💡" },
};

/** Você, "formato Amazon": compact top, shortcut tiles, and sideways shelves instead of one long column. */
export default function HomeShelves({ firstName, firstDream = null, hasJourneys, ownAreas = [], dealWaiting = null, step = null, dreamLater = false, more }: { firstName: string; firstDream?: string | null; hasJourneys: boolean; ownAreas?: OwnArea[]; dealWaiting?: string | null; step?: ReactNode; dreamLater?: boolean; more?: ReactNode }) {
  const t = useT();
  const [today, setToday] = useState<Today | null>(null);
  const [day, setDay] = useState<Day | null>(null);
  const [week, setWeek] = useState<Week | null>(null);
  const [momentum, setMomentum] = useState<MomentumData | null>(null);
  const [hello, setHello] = useState("Olá");
  const [steps, setSteps] = useState<{ mission: boolean; push: boolean; dismissed: boolean } | null>(null);
  // Dream told on the sign-up form (account metadata; Google sign-up keeps it in this browser).
  const [storedDream, setStoredDream] = useState<string | null>(null);
  const [pickOther, setPickOther] = useState(false);
  // Cofrinho lives behind its shortcut only (no copy inside "Mais da MIKA"): opened by #cofrinho.
  const [piggyOpen, setPiggyOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  // Written before signing in and not sent yet (this browser, or with the account).
  const [localDeal, setLocalDeal] = useState<string | null>(null);
  useEffect(() => { queueMicrotask(() => setLocalDeal(peekDealDraft()?.title ?? null)); }, []);
  const waitingDeal = localDeal ?? dealWaiting;
  useEffect(() => {
    let alive = true;
    // Greeting, weather, next step and the 7 days are re-read when the person comes back to the app
    // (it often stays open in the background) and every 30 minutes while visible, so "chuva às 14h"
    // never lingers after 14h and "Bom dia" turns into "Boa tarde".
    let lastLoad = 0;
    const refresh = () => {
      lastLoad = Date.now();
      const hour = Number(new Intl.DateTimeFormat("en-US", { hour: "numeric", hourCycle: "h23", timeZone: tz }).format(new Date()));
      queueMicrotask(() => { if (alive) setHello(hour < 12 ? "Bom dia" : hour < 18 ? "Boa tarde" : "Boa noite"); });
      void get<Today>("/api/mika/today").then(j => { if (alive && j) setToday(j); });
      void get<Day>("/api/mika/concierge-day").then(j => { if (alive && j) setDay(j); });
      if (hasJourneys) void get<MomentumData>("/api/mika/momentum").then(j => { if (alive && j) setMomentum(j); });
      if (hasJourneys) void get<Week>("/api/mika/week").then(j => { if (alive && j) { setWeek(j); if (j.proved > 0) { try { localStorage.setItem("myryra_first_mission", "1"); } catch { /* ignore */ } } } });
    };
    refresh();
    const STALE_MS = 10 * 60_000;
    const onVisible = () => { if (document.visibilityState === "visible" && Date.now() - lastLoad >= STALE_MS) refresh(); };
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("focus", onVisible);
    const timer = window.setInterval(() => { if (document.visibilityState === "visible") refresh(); }, 30 * 60_000);
    const readSteps = () => {
      let mission = false, dismissed = false;
      try { mission = localStorage.getItem("myryra_first_mission") === "1"; dismissed = localStorage.getItem("myryra_onboarding_done") === "1"; } catch { /* ignore */ }
      // Allowed in the browser is not enough: the step is done when the server can reach this device.
      void deviceState().catch(() => "off" as const).then(s => { if (alive) setSteps({ mission, push: s === "on", dismissed }); });
    };
    queueMicrotask(readSteps);
    if (!hasJourneys) queueMicrotask(() => { try { const v = localStorage.getItem(FIRST_DREAM_KEY); if (alive && v) setStoredDream(v); } catch { /* ignore */ } });
    const onCelebrate = () => { try { localStorage.setItem("myryra_first_mission", "1"); } catch { /* ignore */ } readSteps(); };
    window.addEventListener("myryra:celebrate", onCelebrate);
    const openHash = () => {
      const id = window.location.hash.slice(1);
      if (id === "cofrinho") { setPiggyOpen(true); requestAnimationFrame(() => requestAnimationFrame(() => document.getElementById("cofrinho")?.scrollIntoView({ block: "start" }))); return; }
      const el = id ? document.getElementById(id) : null;
      const box = el?.closest("details");
      if (box && !box.open) { box.open = true; el?.scrollIntoView({ block: "start" }); }
    };
    queueMicrotask(openHash);
    window.addEventListener("hashchange", openHash);
    return () => {
      alive = false; window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible); window.removeEventListener("focus", onVisible);
      window.removeEventListener("myryra:celebrate", onCelebrate); window.removeEventListener("hashchange", openHash);
    };
  }, [hasJourneys]);

  const openMika = () => window.dispatchEvent(new CustomEvent("myryra:open-mika", { detail: "" }));
  const myDream = hasJourneys ? null : describeFirstDream(firstDream ?? storedDream);
  const myDreamHref = myDream ? firstDreamHref(firstDream ?? storedDream) : null;
  // "Seus primeiros passos": the first mission counts once any mission was ever completed (not only this week).
  const everDone = momentum ? momentum.idle !== null : false;
  useEffect(() => { if (everDone) { try { localStorage.setItem("myryra_first_mission", "1"); } catch { /* ignore */ } } }, [everDone]);
  const focus = today?.nextMissions[0];
  const otherMissions = today?.nextMissions.slice(1) ?? [];
  const nowCards = (day?.departures.length ?? 0) + (today?.lessonsToday.length ?? 0) + (today?.reviewsDue ? 1 : 0) + otherMissions.length;

  return (
    <div className="space-y-6">
      <header className="rounded-2xl border border-violet-400/30 bg-[#140f2e] p-4">
        <div className="flex items-center gap-3">
          <img src="/myka-transparente.png" alt="" className="h-11 w-11 shrink-0 rounded-full bg-violet-500/15 object-contain" />
          <div className="min-w-0 flex-1">
            <h1 className="text-lg font-bold leading-tight">{t(hello)}{firstName ? `, ${firstName}` : ""}!</h1>
            <p className="line-clamp-2 text-xs text-slate-300"><T>{day?.weather?.advice[0] ?? "A MIKA organiza, ensina, planeja e resolve. Você no centro."}</T></p>
          </div>
          <GoodMorning script={morningScript({
          hello, firstName, weather: day?.weather?.advice[0],
          items: [
            ...(day?.departures ?? []).map(d => `${d.title} às ${hhmm(d.startsAt)}, saia às ${hhmm(d.leaveAt)}`),
            ...(today?.lessonsToday ?? []).map(l => `aula de ${l.topic} às ${hhmm(l.scheduledAt)}`),
            ...(today && today.reviewsDue > 0 ? [today.reviewsDue === 1 ? "uma revisão" : `${today.reviewsDue} revisões`] : []),
            ...(today?.nextMissions ?? []).slice(0, 2).map(m => `a missão ${stepTitle(m.title)}`),
          ],
        })} />
        </div>
        <button type="button" onClick={openMika} className="mt-3 flex min-h-11 w-full items-center gap-2 rounded-xl border border-white/15 bg-white/[0.05] px-3 text-left text-sm text-slate-400 hover:border-violet-400/50">
          <span aria-hidden="true" className="text-violet-300">✦</span> <T>{"Peça à MIKA: jantar, aula, tarefa, viagem..."}</T>
        </button>
      </header>

      {step}

      {!hasJourneys && !dreamLater && (
        <section aria-labelledby="first-minute" className="rounded-2xl border border-orange-300/40 bg-gradient-to-br from-orange-400/[0.12] to-fuchsia-500/[0.08] p-4">
          <p className="text-[11px] font-semibold uppercase tracking-[.2em] text-orange-200"><T>{"Seu primeiro minuto"}</T></p>
          {myDream && myDreamHref && !pickOther ? (<>
            <h2 id="first-minute" className="mt-1 text-lg font-bold"><T>{"Seu sonho"}</T>: {myDream.dream?.emoji ?? "✨"} {myDream.dream ? t(myDream.label) : myDream.label}</h2>
            <p className="mt-1 text-sm text-orange-50/90"><T>{"A MIKA transforma em plano, com a primeira missão para hoje. Leva menos de 1 minuto."}</T></p>
            <Link href={myDreamHref} className="mt-3 flex min-h-12 w-full items-center justify-center rounded-xl bg-orange-500 px-4 text-base font-semibold text-[#1a0d00] hover:bg-orange-400"><T>{"Montar meu plano agora"}</T></Link>
            <button type="button" onClick={() => setPickOther(true)} className="mt-3 text-xs text-orange-100 underline"><T>{"Escolher outro sonho"}</T></button>
          </>) : (<>
          <h2 id="first-minute" className="mt-1 text-lg font-bold"><T>{"Qual é o seu sonho?"}</T></h2>
          <p className="mt-1 text-sm text-orange-50/90">Toque em um: a MIKA monta o plano, a primeira missão cabe no seu dia de hoje{" "}e, se for um sonho de dinheiro, já cria o cofrinho.</p>
          <ul className="mt-3 grid grid-cols-2 gap-2">
            {DREAMS.map(d => (
              <li key={d.slug}><Link href={`/journey?dream=${d.slug}`} className="flex min-h-12 items-center gap-2 rounded-xl border border-white/15 bg-white/[0.06] px-3 text-sm font-semibold hover:border-orange-300/60 hover:bg-orange-400/10"><span aria-hidden="true" className="text-lg">{d.emoji}</span><span className="min-w-0 leading-tight">{d.label}</span></Link></li>
            ))}
          </ul>
          <Link href="/journey#journey-create" className="mt-3 inline-block text-xs text-orange-100 underline"><T>{"Outro sonho? Escreva do seu jeito"}</T></Link>
          </>)}
        </section>
      )}

      {hasJourneys && <MomentumCard data={momentum} />}

      {hasJourneys && today && (focus ? (momentum?.doneToday ? (
        <section aria-labelledby="next-step" className="rounded-2xl border border-emerald-400/40 bg-gradient-to-br from-emerald-500/[0.16] to-violet-500/[0.08] p-4">
          <p className="text-[11px] font-semibold uppercase tracking-[.2em] text-emerald-200"><T>{"Passo de hoje dado ✅"}</T></p>
          <h2 id="next-step" className="mt-1 line-clamp-3 text-lg font-bold leading-snug"><T>{"Amanhã:"}</T> {stepTitle(focus.title)}</h2>
          <p className="mt-1 text-xs text-slate-300"><T>{"Um passo por dia, no seu ritmo. A MIKA lembra você amanhã."}</T></p>
          {momentum.days && <DayStrip days={momentum.days} />}
          <Link href="/journey#journey-trail" className="mt-3 inline-flex min-h-11 items-center rounded-xl border border-emerald-300/40 px-4 text-sm font-semibold text-emerald-100 hover:bg-emerald-400/10"><T>{"Quero adiantar"}</T></Link>
        </section>
      ) : (
        <section aria-labelledby="next-step" className="rounded-2xl border border-violet-400/40 bg-gradient-to-br from-violet-500/[0.18] to-fuchsia-500/[0.08] p-4">
          <p className="truncate text-[11px] font-semibold uppercase tracking-[.2em] text-violet-200"><T>{"Seu próximo passo"}</T> · {focus.journeyTitle}</p>
          <h2 id="next-step" className="mt-1 line-clamp-3 text-lg font-bold leading-snug">{stepTitle(focus.title)}</h2>
          {momentum?.days && momentum.days.some(d => d.done) && <DayStrip days={momentum.days} />}
          <Link href="/journey#journey-trail" className="mt-3 flex min-h-12 w-full items-center justify-center rounded-xl bg-violet-500 px-4 text-base font-semibold text-white hover:bg-violet-400"><T>{"Fazer agora"}</T></Link>
        </section>
      )) : (
        <section aria-labelledby="next-step" className="rounded-2xl border border-emerald-400/30 bg-emerald-400/[0.08] p-4">
          <h2 id="next-step" className="font-bold"><T>{"Tudo em dia por aqui ✨"}</T></h2>
          <p className="mt-1 text-sm text-slate-300"><T>{"Nenhuma missão pendente agora. Quer começar um novo sonho?"}</T></p>
          <Link href="/journey#journey-create" className="mt-3 inline-flex min-h-11 items-center rounded-xl bg-emerald-500 px-4 text-sm font-semibold text-emerald-950 hover:bg-emerald-400"><T>{"Novo sonho"}</T></Link>
        </section>
      ))}

      {waitingDeal ? (
        <section aria-labelledby="home-deal" className="rounded-2xl border border-emerald-300/60 bg-emerald-500/[0.14] p-4">
          <h2 id="home-deal" className="font-bold">🤝 {waitingDeal}</h2>
          <p className="mt-1 text-sm text-slate-200"><T>{"Seu combinado está pronto. Só falta mandar o link no grupo."}</T></p>
          <Link href="/combinado" className="mt-3 flex min-h-12 items-center justify-center rounded-xl bg-emerald-500 px-4 font-semibold text-emerald-950 hover:bg-emerald-400"><T>{"Enviar para o grupo"}</T></Link>
        </section>
      ) : <section aria-labelledby="home-deal" className="rounded-2xl border border-emerald-300/30 bg-emerald-500/[0.06] p-4">
        <h2 id="home-deal" className="font-bold">🤝 <T>{"Chega de “vamos marcar”"}</T></h2>
        <p className="mt-1 text-sm text-slate-300"><T>{"Mande um link no WhatsApp. Cada um diz quando pode, sem criar conta, e a MYRYRA acha a melhor data."}</T></p>
        <Link href="/combinado" className="mt-3 flex min-h-12 items-center justify-center rounded-xl bg-emerald-500 px-4 font-semibold text-emerald-950 hover:bg-emerald-400"><T>{"Combinar com o grupo"}</T></Link>
      </section>}

      <HouseCard />

      <div>
        <nav aria-label={t("Atalhos")} className="grid grid-cols-6 gap-1">
          {SHORTCUTS.map(s => (
            <Link key={s.href} href={s.href} className="flex min-w-0 flex-col items-center rounded-xl py-1 hover:bg-white/[0.05]">
              <span aria-hidden="true" className="flex h-12 w-12 items-center justify-center rounded-full border border-white/10 bg-white/[0.06] text-xl">{s.icon}</span>
              <span className="mt-1 text-center text-[11px] text-slate-200">{t(s.label)}</span>
            </Link>
          ))}
          <button type="button" aria-expanded={moreOpen} aria-controls="mais-atalhos" onClick={() => setMoreOpen(o => !o)} className="flex min-w-0 flex-col items-center rounded-xl py-1 hover:bg-white/[0.05]">
            <span aria-hidden="true" className="flex h-12 w-12 items-center justify-center rounded-full border border-dashed border-white/20 text-xl text-slate-300">{moreOpen ? "−" : "＋"}</span>
            <span className="mt-1 text-center text-[11px] text-slate-200">{t(moreOpen ? "Ver menos" : "Ver mais")}</span>
          </button>
        </nav>
        {moreOpen && <div id="mais-atalhos" className="mt-3"><ShortcutRow items={[...MORE_SHORTCUTS, ...ownAreas.map(a => OWN_SHORTCUTS[a])]} label="Mais atalhos" /></div>}
      </div>

      {piggyOpen && (
        <div className="relative">
          <DreamPiggy />
          <button type="button" onClick={() => { setPiggyOpen(false); const u = new URL(window.location.href); u.hash = ""; window.history.replaceState(window.history.state, "", u.toString()); }}
            className="mt-2 text-xs text-slate-400 underline hover:text-white">✕ <T>{"Fechar cofrinho"}</T></button>
        </div>
      )}

      {hasJourneys && steps && !steps.dismissed && !((steps.mission || everDone) && steps.push) && (() => {
        const items = [
          { done: hasJourneys, label: "Conte seu sonho para a MIKA", href: "/journey#journey-create", cta: "Começar" },
          { done: steps.mission || everDone, label: "Faça a primeira missão (10 minutos)", href: "/journey#journey-trail", cta: "Fazer agora" },
          { done: steps.push, label: "Ative os avisos para não esquecer", href: "#avisos", cta: "Ativar" },
        ];
        const doneCount = items.filter(i => i.done).length;
        return (
          <section aria-labelledby="start-title" className="rounded-2xl border border-orange-300/40 bg-orange-400/[0.08] p-4">
            <div className="flex items-baseline justify-between gap-2"><h2 id="start-title" className="font-bold"><T>{"Seus primeiros passos"}</T></h2><span className="text-xs text-orange-100">{doneCount} de 3</span></div>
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
            <button type="button" onClick={() => { try { localStorage.setItem("myryra_onboarding_done", "1"); } catch { /* ignore */ } setSteps({ ...steps, dismissed: true }); }} className="mt-3 text-xs text-slate-400 underline"><T>{"Esconder"}</T></button>
          </section>
        );
      })()}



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
              <a href={`https://wa.me/?text=${enc(`Oi! Estou a caminho de "${d.title}", mas vou atrasar uns 15 minutos. Desculpe!`)}`} target="_blank" rel="noopener noreferrer" className="mt-2 text-xs text-amber-200 underline"><T>{"⏰ Vou atrasar"}</T></a>
            </ShelfCard>
          ))}
          {today?.lessonsToday.map(l => (
            <ShelfCard key={l.id} href="/mika-professora" tone="emerald">
              <p className="text-[11px] uppercase tracking-wider text-emerald-200">Aula · {hhmm(l.scheduledAt)}</p>
              <h3 className="mt-1 line-clamp-2 font-semibold">{l.topic}</h3>
              <span className="mt-auto pt-3 text-xs text-emerald-200"><T>{"Começar →"}</T></span>
            </ShelfCard>
          ))}
          {today && today.reviewsDue > 0 && (
            <ShelfCard href="/mika-professora" tone="emerald">
              <p className="text-[11px] uppercase tracking-wider text-emerald-200"><T>{"Revisão"}</T></p>
              <h3 className="mt-1 font-semibold">{today.reviewsDue === 1 ? t("1 revisão para hoje") : t("{n} revisões para hoje", { n: today.reviewsDue })}</h3>
              <span className="mt-auto pt-3 text-xs text-emerald-200"><T>{"Revisar →"}</T></span>
            </ShelfCard>
          )}
          {otherMissions.map(m => (
            <ShelfCard key={m.journeyId} href="/journey#journey-trail">
              <p className="truncate text-[11px] uppercase tracking-wider text-violet-200">🎯 {m.journeyTitle}</p>
              <h3 className="mt-1 line-clamp-3 font-semibold">{stepTitle(m.title)}</h3>
              <span className="mt-auto pt-3 text-xs text-violet-200"><T>{"Fazer a missão →"}</T></span>
            </ShelfCard>
          ))}
        </Shelf>
      )}

      <details id="mais" className="group rounded-2xl border border-white/10 bg-white/[0.03] p-3">
        <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-2 text-sm font-semibold text-slate-100">
          <span><T>{"Mais da MIKA"}</T> <span className="font-normal text-slate-400">· <T>{"amanhã, sua semana, avisos"}</T></span></span>
          <span aria-hidden="true" className="text-slate-400 transition group-open:rotate-180">⌄</span>
        </summary>
        <div className="mt-4 space-y-6">
      <CompanionEntry />
      {hasJourneys && <BestTimeCard />}

      {day && day.prepare.length > 0 && (
        <Shelf title="Prepare-se para amanhã">
          {day.prepare.map(p => (
            <ShelfCard key={p.id} tone="violet">
              <p className="text-[11px] uppercase tracking-wider text-violet-200">Amanhã · {hhmm(p.startsAt)}</p>
              <h3 className="mt-1 line-clamp-2 font-semibold">{p.title}</h3>
              <ul className="mt-2 space-y-0.5 text-xs text-slate-300">{p.checklist.slice(0, 4).map(i => <li key={i}>☐ {i}</li>)}</ul>
              <a href={`https://wa.me/?text=${enc(`Olá! Confirmo minha presença em "${p.title}" amanhã às ${hhmm(p.startsAt)}.`)}`} target="_blank" rel="noopener noreferrer" className="mt-auto pt-3 text-xs font-semibold text-emerald-200"><T>{"💬 Confirmar presença"}</T></a>
            </ShelfCard>
          ))}
        </Shelf>
      )}

      {week && week.activeJourneys > 0 && (
        <section aria-label={t("Sua semana")} className="min-w-0">
          <div className="mb-2 flex items-baseline justify-between"><h2 className="text-base font-bold"><T>{"Sua semana"}</T></h2><Link href="/retrospectiva" className="text-xs font-semibold text-violet-200"><T>{"Retrospectiva"}</T></Link></div>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            {[["Missões provadas", `${week.proved}`], ["Faltam", t("{n} missões", { n: week.pending })], ["Aulas", `${week.lessons}`], ["Revisões", `${week.reviews}`]].map(([k, v]) => (
              <div key={k} className="rounded-xl border border-white/10 bg-white/[0.04] p-3"><p className="text-xs text-slate-400">{t(k)}</p><p className="text-lg font-bold">{v}</p></div>
            ))}
          </div>
          {week.pending > 0 && <Link href="/journey#journey-tools" className="mt-3 inline-flex min-h-11 items-center rounded-xl bg-emerald-500 px-4 text-sm font-semibold text-emerald-950 hover:bg-emerald-400"><T>{"Montar minha próxima semana"}</T></Link>}
        </section>
      )}

      <WhatsAppConnect />
      <TelegramConnect />

      <section id="avisos" aria-labelledby="avisos-title" className="scroll-mt-24 space-y-3 rounded-2xl border border-white/10 bg-white/[0.03] p-4">
        <div>
          <h3 id="avisos-title" className="font-semibold">🔔 <T>{"Avisos da MIKA"}</T></h3>
          <p className="mt-1 text-sm text-slate-300"><T>{"Agenda do dia, hora de sair e lembretes das missões, mesmo com o app fechado."}</T></p>
        </div>
        <PushToggle compact />
        {day && (!day.hasCity || !day.hasTravel) && <p className="text-xs text-slate-400">{!day.hasCity ? t("Diga sua cidade para ver o tempo do dia.") + " " : ""}{!day.hasTravel ? t("Informe quanto tempo costuma levar para a hora de sair ficar mais precisa.") + " " : ""}<Link href="/meus-gostos" className="text-sky-200 underline"><T>{"Ajustar em Meus gostos"}</T></Link></p>}
      </section>
      {more}
        </div>
      </details>
    </div>
  );
}
