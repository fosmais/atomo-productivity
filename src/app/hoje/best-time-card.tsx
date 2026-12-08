"use client";

import { useEffect, useState } from "react";
import { saveCloudEvent } from "@/lib/event-cloud";

type Best = { enough: boolean; samples: number; label?: string; nextSlot?: string | null; nextMission?: { title: string; journey: string } | null };
const when = (iso: string) => new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo", weekday: "short", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }).format(new Date(iso));

/** "Agenda que aprende com você": the person's best time, and one tap to put the next mission there. */
export default function BestTimeCard() {
  const [best, setBest] = useState<Best | null>(null);
  const [state, setState] = useState<"idle" | "saving" | "done" | string>("idle");
  useEffect(() => {
    let alive = true;
    fetch("/api/mika/best-times", { cache: "no-store" }).then(r => r.ok ? r.json() : null).then(j => { if (alive && j) setBest(j); }).catch(() => undefined);
    return () => { alive = false; };
  }, []);
  if (!best) return null;
  if (!best.enough || !best.label) return null;
  async function schedule() {
    if (!best?.nextSlot || !best.nextMission) return;
    setState("saving");
    try {
      await saveCloudEvent({ title: `🎯 ${best.nextMission.title}`.slice(0, 120), startsAt: best.nextSlot, endsAt: new Date(Date.parse(best.nextSlot) + 30 * 60_000).toISOString(), notes: `Missão da jornada "${best.nextMission.journey}", no seu melhor horário (sugestão da MIKA).`, eventType: "appointment", category: "personal" });
      setState("done");
    } catch (e) { setState(e instanceof Error ? e.message : "Não foi possível agendar."); }
  }
  return (
    <section aria-label="Seu melhor horário" className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-2xl border border-violet-400/25 bg-violet-500/[0.06] px-4 py-3 text-sm">
      <p className="min-w-0 flex-1"><span aria-hidden="true">🧠</span> Você rende mais <strong>{best.label}</strong></p>
      {best.nextSlot && best.nextMission && (state === "done"
        ? <span className="text-xs text-emerald-200">Missão agendada para {when(best.nextSlot)} ✓</span>
        : <button type="button" disabled={state === "saving"} onClick={() => void schedule()} title={`Agendar "${best.nextMission.title}" para ${when(best.nextSlot)}`} className="min-h-9 shrink-0 rounded-lg bg-violet-500 px-3 text-xs font-semibold hover:bg-violet-400 disabled:opacity-50">
            {state === "saving" ? "Agendando..." : `Agendar próxima missão · ${when(best.nextSlot)}`}
          </button>)}
      {state !== "idle" && state !== "saving" && state !== "done" && <p role="alert" className="w-full text-xs text-rose-200">{state}</p>}
    </section>
  );
}
