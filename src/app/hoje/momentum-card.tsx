"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { MEDALS } from "@/lib/engagement/momentum";
import { useLocale, useT } from "@/components/i18n";

export type MomentumData = { streak: number; idle: number | null; comeback: boolean; medal: { earned: { name: string; emoji: string } | null; next: { name: string; emoji: string; weeks: number } | null; weeksToNext: number }; next: { title: string; journey: string } | null; days?: { date: string; done: boolean }[]; doneToday?: boolean };
type Data = MomentumData;

/** Continuidade diária (roteiro 4/7): the last 7 days, today last; a filled dot is a day with a step taken. */
export function DayStrip({ days }: { days: { date: string; done: boolean }[] }) {
  const t = useT();
  const locale = useLocale();
  const fmt = new Intl.DateTimeFormat(locale, { weekday: "narrow", timeZone: "UTC" });
  const long = new Intl.DateTimeFormat(locale, { weekday: "long", timeZone: "UTC" });
  const count = days.filter(d => d.done).length;
  return (
    <div className="mt-3" aria-label={t("{n} de 7 dias com um passo dado", { n: count })} role="img">
      <ol className="flex gap-1.5" aria-hidden="true">
        {days.map((d, i) => {
          const today = i === days.length - 1;
          const at = new Date(d.date + "T12:00:00Z");
          return (
            <li key={d.date} title={long.format(at)} className="flex flex-1 flex-col items-center gap-1">
              <span className={`grid h-7 w-full max-w-9 place-items-center rounded-full text-[11px] font-bold ${d.done ? "bg-emerald-400 text-emerald-950" : today ? "border-2 border-dashed border-amber-300/70 text-amber-200" : "border border-white/15 text-slate-500"}`}>{d.done ? "✓" : ""}</span>
              <span className={`text-[10px] uppercase ${today ? "font-bold text-white" : "text-slate-400"}`}>{today ? t("hoje") : fmt.format(at)}</span>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

/** "Voltar rápido": no punishment for a missed day; weeks in a row, medals and a gentle comeback. */
export default function MomentumCard({ data }: { data?: Data | null } = {}) {
  const [own, setOwn] = useState<Data | null>(null);
  useEffect(() => {
    if (data !== undefined) return; // Você passes the data it already loaded
    let alive = true;
    fetch("/api/mika/momentum", { cache: "no-store" }).then(r => r.ok ? r.json() : null).then(j => { if (alive && j) setOwn(j as Data); }).catch(() => undefined);
    return () => { alive = false; };
  }, [data]);
  const d = data !== undefined ? data : own;
  if (!d || (!d.comeback && d.streak === 0)) return null;
  if (d.comeback) {
    return (
      <section aria-label="Voltar hoje" className="rounded-2xl border border-fuchsia-300/40 bg-gradient-to-r from-fuchsia-600/20 to-violet-600/20 p-4">
        <p className="font-bold">💜 Sentimos sua falta, sem cobrança</p>
        <p className="mt-1 text-sm text-fuchsia-50/90">Faz {d.idle} dias. Recomeçar com uma missão curta já conta para a sua semana{d.streak ? ` e mantém suas ${d.streak} semana(s) seguidas` : ""}.</p>
        {d.next && <Link href="/journey#journey-trail" className="mt-3 inline-flex min-h-11 items-center rounded-xl bg-fuchsia-600 px-4 text-sm font-semibold hover:bg-fuchsia-500">Fazer agora: {d.next.title.slice(0, 50)}{d.next.title.length > 50 ? "…" : ""} →</Link>}
      </section>
    );
  }
  return (
    <section aria-label="Semanas seguidas" className="flex items-center gap-3 rounded-2xl border border-amber-300/30 bg-amber-400/[0.07] p-3">
      <span aria-hidden="true" className="text-2xl">{d.medal.earned?.emoji ?? "🔥"}</span>
      <div className="min-w-0 flex-1">
        <p className="text-sm font-bold">{d.streak} semana{d.streak > 1 ? "s" : ""} seguida{d.streak > 1 ? "s" : ""} avançando{d.medal.earned ? ` · Medalha ${d.medal.earned.name}` : ""}</p>
        <p className="text-xs text-amber-50/80">{d.medal.next ? `Faltam ${d.medal.weeksToNext} para a ${d.medal.next.emoji} ${d.medal.next.name}. ` : "Você chegou ao Diamante! "}Uma missão por semana mantém a sequência.</p>
        <p className="sr-only">Medalhas: {MEDALS.map(m => `${m.name} em ${m.weeks} semanas`).join(", ")}.</p>
      </div>
    </section>
  );
}
