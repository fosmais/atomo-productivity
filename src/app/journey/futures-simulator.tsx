"use client";

import Link from "next/link";
import { useState } from "react";
import { T, useLocale, useT } from "@/components/i18n";
import { brDate } from "@/lib/life/life-panel";
import { DEFAULT_PER_WEEK, scenarios, simulateFuture, vsTargetText } from "@/lib/life/futures";

// Roteiro 7/7 — Simulador de Futuros, destaque do Premium. Free/Pro (once plan limits are on)
// see today's future and a locked preview of the others.
export type FutureJourney = { id: string; title: string; target: string | null; remaining: number; observedPerWeek: number | null };

export default function FuturesSimulator({ journeys, access }: { journeys: FutureJourney[]; access: "full" | "preview" }) {
  const t = useT();
  const num = new Intl.NumberFormat(useLocale(), { maximumFractionDigits: 1 });
  const open = journeys.filter(j => j.remaining > 0);
  const [selected, setSelected] = useState(open[0]?.id ?? "");
  const j = open.find(x => x.id === selected) ?? open[0];
  const base = Math.max(1, Math.min(7, Math.round(j?.observedPerWeek ?? DEFAULT_PER_WEEK)));
  const [perWeek, setPerWeek] = useState<Record<string, number>>({});
  if (!j) return null;
  const full = access === "full";
  const chosen = perWeek[j.id] ?? base;
  const list = scenarios(j.remaining, j.observedPerWeek, j.target);
  const custom = simulateFuture({ remaining: j.remaining, perWeek: chosen, target: j.target });
  const vs = (v: number | null) => { const s = vsTargetText(v); return s ? t(s) : null; };

  return (
    <section aria-labelledby="futures-title" className="relative overflow-hidden rounded-2xl border border-fuchsia-300/40 bg-gradient-to-br from-fuchsia-600/[0.18] via-violet-700/[0.16] to-slate-950 p-4">
      <p className="text-[11px] font-bold uppercase tracking-[.2em] text-fuchsia-200">💎 <T>{"Premium · Simulador de Futuros"}</T></p>
      <h3 id="futures-title" className="mt-1 text-lg font-bold text-white"><T>{"E se você acelerar?"}</T></h3>
      <p className="mt-1 text-xs text-violet-100"><T>{"Veja quando o sonho chega em cada ritmo, com os números da sua jornada."}</T></p>

      {open.length > 1 && (
        <div className="mt-3 flex flex-wrap gap-1.5" role="group" aria-label={t("Escolha o sonho")}>
          {open.map(x => (
            <button key={x.id} type="button" aria-pressed={x.id === j.id} onClick={() => setSelected(x.id)}
              className={`min-h-9 rounded-full border px-3 text-xs font-semibold ${x.id === j.id ? "border-fuchsia-300 bg-fuchsia-400/25 text-white" : "border-white/15 text-slate-200"}`}>{x.title}</button>
          ))}
        </div>
      )}

      <ul className="mt-3 grid grid-cols-2 gap-2">
        {list.map(s => {
          const locked = !full && s.id !== "today";
          return (
            <li key={s.id} className={`relative rounded-xl border p-3 ${s.id === "today" ? "border-violet-300/40 bg-white/[0.05]" : s.id === "pause" ? "border-amber-300/30 bg-amber-400/[0.06]" : "border-emerald-300/30 bg-emerald-400/[0.06]"}`}>
              <p className="text-[11px] font-semibold text-slate-200"><T>{s.label}</T></p>
              <div className={locked ? "select-none blur-[6px]" : ""} aria-hidden={locked}>
                <p className="mt-1 text-base font-black text-white">{brDate(s.future.arrival)}</p>
                <p className="text-[11px] text-slate-300">{t("{n} por semana", { n: num.format(s.perWeek) })}{vs(s.future.vsTarget) ? ` · ${vs(s.future.vsTarget)}` : ""}</p>
              </div>
              {locked && <span className="absolute inset-0 grid place-items-center text-lg" aria-label={t("Disponível no Premium")}>🔒</span>}
            </li>
          );
        })}
      </ul>

      <div className={`mt-4 rounded-xl border border-white/10 bg-slate-950/50 p-3 ${full ? "" : "opacity-60"}`}>
        <label htmlFor="futures-pace" className="flex items-center justify-between text-xs font-semibold text-white">
          <span><T>{"Teste o seu ritmo"}</T></span><span>{t("{n} passos por semana", { n: chosen })}</span>
        </label>
        <input id="futures-pace" type="range" min={1} max={7} step={1} value={chosen} disabled={!full}
          onChange={e => setPerWeek(p => ({ ...p, [j.id]: Number(e.target.value) }))} className="mt-2 w-full accent-fuchsia-400" />
        <p className="mt-1 text-sm text-violet-50" aria-live="polite">
          {full ? <>{t("Chega em {date}", { date: brDate(custom.arrival) })}{vs(custom.vsTarget) ? ` · ${vs(custom.vsTarget)}` : ""}</> : <T>{"Mova o ritmo e veja a data mudar na hora."}</T>}
        </p>
      </div>

      {!full && (
        <Link href="/planos#premium" className="mt-4 flex min-h-12 w-full items-center justify-center rounded-xl bg-gradient-to-r from-fuchsia-500 to-violet-500 px-4 text-sm font-bold text-white hover:from-fuchsia-400 hover:to-violet-400">
          💎 <T>{"Desbloquear no Premium"}</T>
        </Link>
      )}
    </section>
  );
}
