"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import UniverseNav from "@/components/universe-nav";
import PlanetHeader, { PAGE_WIDTH } from "@/components/planet-header";
import PushToggle from "@/components/push-toggle";
import { ROUTINE_HOURS, ROUTINE_TEMPLATES, WEEKDAYS, scheduleLabel, type RoutineTemplate } from "@/lib/routines/templates";

type Routine = { id: string; template: string; enabled: boolean; hour: number; weekday: number | null };
type Run = { routine_id: string; run_date: string; summary: string; created_at: string };

const HOURS = Array.from({ length: ROUTINE_HOURS.max - ROUTINE_HOURS.min + 1 }, (_, i) => ROUTINE_HOURS.min + i);
const select = "h-10 rounded-lg border border-white/15 bg-slate-950 px-2 text-sm text-white";

/** Rotinas da MIKA: ready automations the person turns on, with their own time and day. */
export default function RoutinesPage() {
  const [routines, setRoutines] = useState<Routine[] | null>(null);
  const [runs, setRuns] = useState<Run[]>([]);
  const [limit, setLimit] = useState<number | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [message, setMessage] = useState<{ text: string; upgrade?: boolean } | null>(null);

  async function load() {
    const r = await fetch("/api/mika/routines", { cache: "no-store" }).catch(() => null);
    const j = r?.ok ? await r.json().catch(() => null) : null;
    if (!j) { setRoutines([]); setMessage({ text: "Não foi possível carregar suas rotinas agora." }); return; }
    setRoutines(j.routines as Routine[]); setRuns(j.runs as Run[]); setLimit(j.limit as number | null);
  }
  useEffect(() => {
    let alive = true;
    void (async () => { if (alive) await load(); })();
    return () => { alive = false; };
  }, []);

  async function save(t: RoutineTemplate, patch: Partial<Routine>) {
    const current = routines?.find(r => r.template === t.id);
    const next = { template: t.id, enabled: patch.enabled ?? current?.enabled ?? true, hour: patch.hour ?? current?.hour ?? t.hour, weekday: patch.weekday !== undefined ? patch.weekday : current?.weekday ?? t.weekday };
    setBusy(t.id); setMessage(null);
    const r = await fetch("/api/mika/routines", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(next) }).catch(() => null);
    const j = r ? await r.json().catch(() => ({})) : {};
    setBusy(null);
    if (!r?.ok) { setMessage({ text: (j as { error?: string }).error ?? "Não foi possível salvar agora.", upgrade: (j as { code?: string }).code === "PLAN_LIMIT_ROUTINES" }); return; }
    const saved = (j as { routine: Routine }).routine;
    setRoutines(list => [...(list ?? []).filter(x => x.template !== saved.template), saved]);
    if (patch.enabled) setMessage({ text: `Pronto! ${t.emoji} ${t.title}: ${scheduleLabel(saved)}.` });
  }

  const on = (routines ?? []).filter(r => r.enabled).length;
  const titleOf = (id: string) => { const r = routines?.find(x => x.id === id); const t = ROUTINE_TEMPLATES.find(x => x.id === r?.template); return t ? `${t.emoji} ${t.title}` : "Rotina"; };

  return (
    <main className="min-h-dvh bg-[#070b1a] px-3 pb-[calc(7rem+env(safe-area-inset-bottom))] pt-5 text-white sm:px-6 lg:pt-0 lg:pb-8">
      <UniverseNav active="voce" />
      <div className={`${PAGE_WIDTH} space-y-5`}>
        <Link href="/hoje" className="text-sm text-violet-300">← Voltar</Link>
        <PlanetHeader planet="voce" mascot title="Rotinas da MIKA" subtitle="Ligue o que você quer que a MIKA faça por você, no horário que preferir. Desligue quando quiser." />
        {routines === null && <p className="text-sm text-slate-400">Carregando...</p>}
        {routines !== null && (
          <>
            <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-white/10 bg-white/[0.04] p-3 text-sm">
              <span>{on} rotina{on === 1 ? "" : "s"} ligada{on === 1 ? "" : "s"}{limit !== null ? ` de ${limit} do seu plano` : ""}</span>
              <span className="text-slate-400">· Para receber os avisos, deixe as notificações ligadas:</span>
              <PushToggle compact />
            </div>
            {message && <p role="status" className="rounded-xl border border-violet-300/30 bg-violet-500/10 p-3 text-sm">{message.text}{message.upgrade && <> <Link href="/planos" className="underline">Ver planos</Link></>}</p>}
            <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {ROUTINE_TEMPLATES.map(t => {
                const r = routines.find(x => x.template === t.id);
                const enabled = !!r?.enabled;
                const hour = r?.hour ?? t.hour, weekday = r ? r.weekday : t.weekday;
                return (
                  <li key={t.id} className={`flex flex-col rounded-2xl border p-4 ${enabled ? "border-violet-400/60 bg-violet-500/10" : "border-white/10 bg-white/[0.03]"}`}>
                    <p className="text-2xl" aria-hidden="true">{t.emoji}</p>
                    <h2 className="mt-1 font-bold">{t.title}</h2>
                    <p className="mt-1 flex-1 text-xs text-slate-300">{t.description}</p>
                    <div className="mt-3 flex flex-wrap gap-2">
                      {t.weekday !== null && (
                        <select aria-label={`Dia da rotina ${t.title}`} value={weekday ?? 0} disabled={busy === t.id} onChange={e => void save(t, { weekday: Number(e.target.value), enabled })} className={select}>
                          {WEEKDAYS.map((d, i) => <option key={d} value={i}>{d}</option>)}
                        </select>
                      )}
                      <select aria-label={`Horário da rotina ${t.title}`} value={hour} disabled={busy === t.id} onChange={e => void save(t, { hour: Number(e.target.value), enabled })} className={select}>
                        {HOURS.map(h => <option key={h} value={h}>{h}h</option>)}
                      </select>
                    </div>
                    <button type="button" disabled={busy === t.id} aria-pressed={enabled} onClick={() => void save(t, { enabled: !enabled })}
                      className={`mt-3 min-h-11 rounded-xl text-sm font-semibold disabled:opacity-50 ${enabled ? "border border-white/20 text-slate-200 hover:bg-white/5" : "bg-violet-600 hover:bg-violet-500"}`}>
                      {busy === t.id ? "Salvando..." : enabled ? "✓ Ligada · desligar" : "Ligar"}
                    </button>
                  </li>
                );
              })}
            </ul>
            <section aria-labelledby="runs-title" className="rounded-2xl border border-white/10 bg-white/[0.03] p-4">
              <h2 id="runs-title" className="font-bold">✦ O que a MIKA fez por você</h2>
              {runs.length === 0 ? <p className="mt-1 text-sm text-slate-400">Assim que uma rotina rodar, ela aparece aqui.</p> : (
                <ul className="mt-2 space-y-2 text-sm">
                  {runs.map(x => (
                    <li key={x.routine_id + x.run_date} className="flex gap-3">
                      <span className="shrink-0 text-xs text-slate-400">{new Date(x.created_at).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit", timeZone: "America/Sao_Paulo" })}</span>
                      <span><b>{titleOf(x.routine_id)}</b> · {x.summary}</span>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </>
        )}
      </div>
    </main>
  );
}
