"use client";

import { useState } from "react";
import { useT } from "@/components/i18n";
import { costOfWaiting, MINUTE_CHOICES } from "@/lib/journey/time-machine";

/** Entrega 2 · Time Machine: shown with the plan preview, right before "Começar hoje". */
export default function TimeMachineCard({ daysPerWeek, monthly, targetDate }: { daysPerWeek: number; monthly: boolean; targetDate: string }) {
  const tx = useT();
  const [minutes, setMinutes] = useState<number>(20);
  const r = costOfWaiting({ daysPerWeek, monthly, minutesPerSession: minutes, targetDate: targetDate || undefined });
  const pace = monthly ? tx("1 vez por mês") : tx("{n}x por semana", { n: daysPerWeek });
  return (
    <section aria-labelledby="time-machine-title" className="rounded-xl border border-amber-300/40 bg-amber-400/[0.08] p-3">
      <h4 id="time-machine-title" className="font-bold text-amber-100">⌛ {tx("O custo de não começar")}</h4>
      <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-slate-300">
        <span>{pace} ·</span>
        {MINUTE_CHOICES.map(m => (
          <button key={m} type="button" aria-pressed={minutes === m} onClick={() => setMinutes(m)}
            className={`min-h-9 rounded-full border px-3 ${minutes === m ? "border-amber-300 bg-amber-400/20 text-amber-50" : "border-white/20 text-slate-200 hover:bg-white/10"}`}>
            {tx("{n} min", { n: m })}
          </button>
        ))}
      </div>
      <p className="mt-3 text-sm text-slate-100">
        {tx("Começando hoje, em 1 ano são {h} horas dedicadas ao seu sonho.", { h: r.yearNow })}{" "}
        <strong className="text-amber-100">{tx("Se deixar para daqui a 6 meses, serão só {h} horas.", { h: r.yearLater })}</strong>
      </p>
      {r.target && r.target.now > r.target.later && (
        <p className="mt-1 text-sm text-slate-300">{tx("Até a sua data: {now} h começando hoje, {later} h se começar daqui a 1 mês.", { now: r.target.now, later: r.target.later })}</p>
      )}
      <p className="mt-2 text-[11px] text-slate-400">{tx("Conta simples com o ritmo que você escolheu. A primeira missão cabe em poucos minutos.")}</p>
    </section>
  );
}
