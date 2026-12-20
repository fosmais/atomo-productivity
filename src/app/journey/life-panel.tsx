"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { T, useT } from "@/components/i18n";
import { AREAS, brDate, type AreaId, type BalanceArea } from "@/lib/life/life-panel";
import FuturesSimulator from "./futures-simulator";

// Roteiro 6/7 — "Painel da vida": progress of each active dream, Life Cost and Life Balance.
type Row = { id: string; title: string; area: AreaId | null; target: string | null; projected: string | null; pace: string; done: number; total: number; percent: number; idle: number; cost: "idle" | "late" | "ok"; costText: string | null; steps30: number; remaining: number; observedPerWeek: number | null };
type Data = { journeys: Row[]; balance: { areas: BalanceArea[]; covered: number; neglected: BalanceArea | null }; futures?: "full" | "preview" };

const emojiOf = (area: AreaId | null) => AREAS.find(a => a.id === area)?.emoji ?? "✧";

export default function LifePanel() {
  const t = useT();
  const [data, setData] = useState<Data | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let alive = true;
    fetch("/api/mika/life", { cache: "no-store" })
      .then(r => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then(j => { if (alive) setData(j as Data); })
      .catch(() => { if (alive) setFailed(true); });
    return () => { alive = false; };
  }, []);

  if (failed) return <p role="status" className="rounded-2xl border border-white/10 bg-white/[0.03] p-4 text-sm text-slate-300"><T>{"O painel não carregou agora. Tente de novo em instantes."}</T></p>;
  if (!data) return <p role="status" className="rounded-2xl border border-white/10 bg-white/[0.03] p-4 text-sm text-slate-400"><T>{"Montando o seu painel..."}</T></p>;
  if (!data.journeys.length) return (
    <div className="rounded-2xl border border-violet-400/25 bg-violet-500/[0.06] p-4 text-sm text-violet-100">
      <T>{"Nenhum sonho ativo agora. Comece um e o painel mostra o seu progresso, o custo de esperar e o equilíbrio da sua vida."}</T>
      <a href="#journey-create-details" className="mt-3 flex min-h-11 items-center justify-center rounded-xl bg-violet-500 px-4 font-semibold text-white"><T>{"＋ Começar um sonho"}</T></a>
    </div>
  );

  const { balance } = data;
  const maxSteps = Math.max(1, ...balance.areas.map(a => a.steps30));
  const late = data.journeys.filter(j => j.cost !== "ok");

  return (
    <div className="space-y-5">
      {/* Life Cost first when a dream is paused or late: it is the one thing to act on. */}
      {late.length > 0 && (
        <section aria-labelledby="life-cost-title" className="rounded-2xl border border-amber-300/40 bg-amber-400/[0.08] p-4">
          <p className="text-[11px] font-bold uppercase tracking-[.2em] text-amber-200"><T>{"Life Cost"}</T></p>
          <h3 id="life-cost-title" className="mt-1 text-lg font-bold text-white"><T>{"O custo de esperar"}</T></h3>
          <ul className="mt-3 space-y-3">
            {late.map(j => (
              <li key={j.id} className="rounded-xl border border-white/10 bg-slate-950/40 p-3">
                <p className="text-sm font-semibold text-white">{emojiOf(j.area)} {j.title}</p>
                {j.costText && <p className="mt-1 text-xs text-amber-100"><T>{j.costText}</T></p>}
              </li>
            ))}
          </ul>
          <a href="#journey-trail" className="mt-3 flex min-h-11 items-center justify-center rounded-xl bg-amber-400 px-4 text-sm font-bold text-amber-950 hover:bg-amber-300"><T>{"Dar um passo hoje"}</T></a>
        </section>
      )}

      <section aria-labelledby="life-progress-title" className="rounded-2xl border border-violet-400/25 bg-[#15132c] p-4">
        <p className="text-[11px] font-bold uppercase tracking-[.2em] text-violet-300"><T>{"Indicadores"}</T></p>
        <h3 id="life-progress-title" className="mt-1 text-lg font-bold text-white"><T>{"Seus sonhos ativos"}</T></h3>
        <ul className="mt-3 space-y-3">
          {data.journeys.map(j => (
            <li key={j.id} className="rounded-xl border border-white/10 bg-slate-950/40 p-3">
              <div className="flex items-start justify-between gap-3">
                <p className="min-w-0 text-sm font-semibold text-white">{emojiOf(j.area)} {j.title}</p>
                <span className="shrink-0 text-sm font-black text-white">{j.percent}%</span>
              </div>
              <div className="mt-2 h-2 overflow-hidden rounded-full bg-white/10" role="progressbar" aria-label={t("Progresso de {title}", { title: j.title })} aria-valuenow={j.percent} aria-valuemin={0} aria-valuemax={100}>
                <div className={`h-full rounded-full ${j.cost === "ok" ? "bg-gradient-to-r from-violet-500 to-fuchsia-400" : "bg-amber-400"}`} style={{ width: `${j.percent}%` }} />
              </div>
              <p className="mt-2 text-[11px] text-slate-300">
                {t("{done} de {total} missões", { done: j.done, total: j.total })}
                {j.projected ? ` · ${t("chegada no seu ritmo: {date}", { date: brDate(j.projected) })}` : j.target ? ` · ${t("meta: {date}", { date: brDate(j.target) })}` : ""}
              </p>
            </li>
          ))}
        </ul>
      </section>

      <FuturesSimulator journeys={data.journeys} access={data.futures ?? "preview"} />

      <section aria-labelledby="life-balance-title" className="rounded-2xl border border-emerald-400/25 bg-emerald-500/[0.05] p-4">
        <p className="text-[11px] font-bold uppercase tracking-[.2em] text-emerald-200"><T>{"Life Balance"}</T></p>
        <h3 id="life-balance-title" className="mt-1 text-lg font-bold text-white"><T>{"O equilíbrio da sua vida"}</T></h3>
        <p className="mt-1 text-xs text-slate-300">{t("{n} de 5 áreas com um sonho andando · passos nos últimos 30 dias", { n: balance.covered })}</p>
        <ul className="mt-3 space-y-2.5">
          {balance.areas.map(a => (
            <li key={a.id} className="grid grid-cols-[minmax(0,9.5rem)_1fr_auto] items-center gap-2 text-xs">
              <span className="truncate text-slate-200">{a.emoji} <T>{a.label}</T></span>
              <span className="h-2 overflow-hidden rounded-full bg-white/10" aria-hidden="true"><span className="block h-full rounded-full bg-emerald-400" style={{ width: `${a.journeys ? Math.max(6, Math.round((a.steps30 / maxSteps) * 100)) : 0}%` }} /></span>
              <span className={`w-16 text-right ${a.journeys ? "text-emerald-100" : "text-slate-500"}`}>{a.journeys ? t(a.steps30 === 1 ? "{n} passo" : "{n} passos", { n: a.steps30 }) : t("sem sonho")}</span>
            </li>
          ))}
        </ul>
        {balance.neglected && (
          <Link href={balance.neglected.suggestion.href} className="mt-4 flex items-center gap-3 rounded-xl border border-emerald-300/30 bg-slate-950/40 p-3 hover:bg-emerald-400/10">
            <span aria-hidden="true" className="text-2xl">{balance.neglected.emoji}</span>
            <span className="min-w-0 flex-1 text-sm"><strong className="block text-white">{t("{area} está sem sonho", { area: t(balance.neglected.label) })}</strong><span className="block text-xs text-emerald-100">{t("Que tal: {label}", { label: t(balance.neglected.suggestion.label) })}</span></span>
            <span aria-hidden="true" className="text-emerald-200">→</span>
          </Link>
        )}
      </section>
    </div>
  );
}
