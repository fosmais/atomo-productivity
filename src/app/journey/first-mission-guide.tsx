"use client";

import { T, useT } from "@/components/i18n";
import { useEffect, useState } from "react";

// Roteiro 3/7 — primeira missão guiada. Shown only while a journey has no completed mission:
// 1) entender o passo, 2) fazer por 10 minutos (cronômetro + ajuda da MIKA), 3) concluir e ganhar MYRAs.
// Client-only: the timer start lives in localStorage, completion uses the trail's existing flow.
export const FIRST_MISSION_MINUTES = 10;
const storageKey = (missionId: string) => `myryra:first-mission:${missionId}`;
export const missionStep = (title: string) => title.replace(/^(Semana|Mês) \d+:\s*/, "").trim();

export default function FirstMissionGuide({ journeyTitle, mission, isLesson, busy, onOpenLesson, onComplete }: {
  journeyTitle: string;
  mission: { id: string; title: string };
  isLesson: boolean;
  busy: boolean;
  onOpenLesson: () => void;
  onComplete: () => void;
}) {
  const t = useT();
  const step = missionStep(mission.title);
  const [startedAt, setStartedAt] = useState<number | null>(null);
  const [now, setNow] = useState(0);

  useEffect(() => {
    let alive = true;
    queueMicrotask(() => {
      if (!alive) return;
      try { const v = Number(localStorage.getItem(storageKey(mission.id))); setStartedAt(Number.isFinite(v) && v > 0 ? v : null); } catch { setStartedAt(null); }
      setNow(Date.now());
    });
    // Arriving from "Começar minha 1ª missão" (#first-mission) before the trail had loaded: bring the guide into view.
    if (window.location.hash === "#first-mission") requestAnimationFrame(() => document.getElementById("first-mission")?.scrollIntoView({ behavior: "smooth", block: "start" }));
    return () => { alive = false; };
  }, [mission.id]);

  useEffect(() => {
    if (!startedAt) return;
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [startedAt]);

  const total = FIRST_MISSION_MINUTES * 60;
  const elapsed = startedAt ? Math.max(0, Math.floor((now - startedAt) / 1000)) : 0;
  const left = Math.max(0, total - elapsed);
  const timeUp = !!startedAt && left === 0;
  const mmss = `${String(Math.floor(left / 60)).padStart(2, "0")}:${String(left % 60).padStart(2, "0")}`;
  const current = !startedAt ? 1 : 2; // step 3 is always available: done early is fine

  function start() {
    const at = Date.now();
    try { localStorage.setItem(storageKey(mission.id), String(at)); } catch { /* timer still runs in memory */ }
    setStartedAt(at); setNow(at);
    if (isLesson) onOpenLesson();
  }
  function restart() {
    try { localStorage.removeItem(storageKey(mission.id)); } catch { /* ignore */ }
    setStartedAt(null);
  }
  const askMika = () => window.dispatchEvent(new CustomEvent("myryra:open-mika", { detail: t("Me ajuda a fazer agora a minha primeira missão: {step}", { step }) }));

  const dot = (n: number) => `grid h-7 w-7 shrink-0 place-items-center rounded-full text-xs font-bold ${n < current ? "bg-emerald-500 text-emerald-950" : n === current ? "bg-amber-300 text-amber-950" : "border border-white/25 text-slate-300"}`;

  return (
    <section id="first-mission" aria-labelledby="first-mission-title" className="mt-5 scroll-mt-24 rounded-2xl border border-amber-300/50 bg-gradient-to-br from-amber-400/[0.14] via-fuchsia-500/[0.10] to-violet-900/40 p-4 shadow-[0_0_30px_rgba(251,191,36,0.12)]">
      <p className="text-[11px] font-bold uppercase tracking-[.2em] text-amber-200"><T>{"Sua 1ª missão · com a MIKA"}</T></p>
      <h3 id="first-mission-title" className="mt-1 text-lg font-bold leading-snug text-white">{step}</h3>
      <p className="mt-1 text-xs text-violet-100"><T>{"O menor passo real rumo a"}</T> <strong>{journeyTitle}</strong>. <T>{"Leva uns 10 minutos."}</T></p>

      <ol className="mt-4 space-y-3">
        <li className="flex gap-3">
          <span aria-hidden="true" className={dot(1)}>{current > 1 ? "✓" : "1"}</span>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold text-white"><T>{"Entenda o passo"}</T></p>
            <p className="text-xs text-slate-300"><T>{isLesson ? "É uma aula curta: a MIKA explica, você pratica e ela avalia." : "Não precisa ficar perfeito. Feito hoje vale mais que perfeito amanhã."}</T></p>
            <button type="button" onClick={askMika} className="mt-2 inline-flex min-h-9 items-center rounded-lg border border-violet-300/40 px-3 text-xs font-semibold text-violet-100 hover:bg-violet-500/15">✦ <T>{"Não sei por onde começar"}</T></button>
          </div>
        </li>
        <li className="flex gap-3">
          <span aria-hidden="true" className={dot(2)}>2</span>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold text-white"><T>{"Faça por 10 minutos"}</T></p>
            {!startedAt ? (
              <button type="button" onClick={start} className="mt-2 inline-flex min-h-11 items-center rounded-xl bg-amber-400 px-4 text-sm font-bold text-amber-950 hover:bg-amber-300">▶ <T>{isLesson ? "Começar a aula agora" : "Começar agora"}</T></button>
            ) : (
              <div className="mt-2 flex flex-wrap items-center gap-3">
                <span role="timer" aria-live="off" aria-label={t("Tempo restante")} className={`text-2xl font-black tabular-nums ${timeUp ? "text-emerald-300" : "text-amber-200"}`}>{mmss}</span>
                <span className="text-xs text-slate-300"><T>{timeUp ? "Tempo! Fez o que dava? Já conta." : "Foco nesse passo. A MIKA espera você aqui."}</T></span>
                <button type="button" onClick={restart} className="text-xs text-slate-400 underline"><T>{"Recomeçar"}</T></button>
              </div>
            )}
          </div>
        </li>
        <li className="flex gap-3">
          <span aria-hidden="true" className={dot(3)}>3</span>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold text-white"><T>{"Conclua e ganhe +10 MYRAs"}</T></p>
            <p className="text-xs text-slate-300"><T>{isLesson ? "Depois que a MIKA avaliar seu exercício com 70 pontos ou mais." : "Terminou antes dos 10 minutos? Pode concluir."}</T></p>
            <button type="button" disabled={busy} onClick={onComplete} className="mt-2 flex min-h-12 w-full items-center justify-center rounded-xl bg-emerald-500 px-4 text-base font-bold text-emerald-950 hover:bg-emerald-400 disabled:opacity-50"><T>{busy ? "Salvando..." : "✓ Fiz! Concluir a missão"}</T></button>
          </div>
        </li>
      </ol>
    </section>
  );
}
