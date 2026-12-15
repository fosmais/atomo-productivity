"use client";

import { T, useT } from "@/components/i18n";
import { useMemo, useState } from "react";
import { LEVELS, buildSeries, type Frequency, type Level } from "@/lib/learning/series";

type Created = { id: string; topic: string; level: string; status: string; scheduled_at: string | null; duration_minutes?: number; created_at: string; journey_id: string | null };

const FREQ: { id: Frequency; label: string }[] = [
  { id: "weekly", label: "1x por semana" },
  { id: "twice-weekly", label: "2x por semana" },
  { id: "daily", label: "Todo dia" },
];

/** Default start: tomorrow at 19:00 on the person's clock, as a datetime-local value. */
function tomorrowAt19() {
  const d = new Date(Date.now() + 86_400_000);
  d.setHours(19, 0, 0, 0);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T19:00`;
}
const when = (iso: string) => new Date(iso).toLocaleString("pt-BR", { weekday: "short", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });

/**
 * "Trilha de aulas": creates several MIKA Professora lessons on fixed days, with the
 * level rising along the way. Each one lands in the Agenda MYRYRA (and on the phone
 * calendar when connected) and gets a push reminder before it starts.
 */
export default function LessonSeries({ topic: initialTopic, from: initialFrom, to: initialTo, frequency: initialFrequency, durationMinutes, journeyId, onCreated, onClose }: {
  topic: string; from?: Level; to?: Level; frequency?: Frequency; durationMinutes: number; journeyId: string;
  onCreated: (sessions: Created[]) => void; onClose: () => void;
}) {
  const tx = useT();
  const [topic, setTopic] = useState(initialTopic);
  const [from, setFrom] = useState<Level>(initialFrom ?? "iniciante");
  const [to, setTo] = useState<Level>(initialTo ?? initialFrom ?? "intermediário");
  const [frequency, setFrequency] = useState<Frequency>(initialFrequency ?? "weekly");
  const [count, setCount] = useState(6);
  const [start, setStart] = useState(tomorrowAt19);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState(0);

  const preview = useMemo(() => {
    try { return { items: buildSeries({ topic, from, to, count, startIso: new Date(start).toISOString(), frequency }), error: "" }; }
    catch (e) { return { items: [], error: e instanceof Error ? e.message : "Revise os dados da trilha." }; }
  }, [topic, from, to, count, start, frequency]);

  async function create() {
    if (busy || !preview.items.length) return;
    setBusy(true); setError(""); setDone(0);
    const created: Created[] = [];
    try {
      for (const item of preview.items) {
        const response = await fetch("/api/mika/lessons/sessions", {
          method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ journeyId: journeyId || null, topic: item.topic, level: item.level, durationMinutes, scheduledAt: item.scheduledAt }),
        });
        const json = await response.json().catch(() => ({}));
        if (!response.ok || !json.session) throw new Error(json.error || "Não foi possível criar todas as aulas.");
        created.push(json.session as Created);
        setDone(created.length);
      }
      onCreated(created);
    } catch (e) {
      if (created.length) onCreated(created);
      setError(`${e instanceof Error ? e.message : "Falha ao criar a trilha."}${created.length ? ` ${created.length} de ${preview.items.length} aulas foram criadas.` : ""}`);
    } finally { setBusy(false); }
  }

  const select = "mt-1 w-full rounded-xl border border-white/15 bg-white/[0.05] p-2.5 text-sm text-white";
  return (
    <section aria-labelledby="series-title" className="space-y-3 rounded-2xl border border-fuchsia-300/30 bg-fuchsia-500/[0.06] p-4">
      <div className="flex items-start justify-between gap-2">
        <div>
          <h3 id="series-title" className="font-semibold"><T>{"🗓️ Trilha de aulas"}</T></h3>
          <p className="text-xs text-slate-300"><T>{"A MIKA marca as aulas nos dias certos e o nível sobe ao longo da trilha."}</T></p>
        </div>
        <button type="button" onClick={onClose} aria-label={tx("Fechar trilha")} className="rounded-lg px-2 text-slate-300 hover:bg-white/10">✕</button>
      </div>
      <label className="block text-xs text-slate-300"><T>{"Assunto"}</T>
        <input value={topic} onChange={e => setTopic(e.target.value)} maxLength={100} className={select} />
      </label>
      <div className="grid grid-cols-2 gap-2">
        <label className="text-xs text-slate-300"><T>{"Do nível"}</T>
          <select value={from} onChange={e => setFrom(e.target.value as Level)} className={select}>{LEVELS.map(l => <option key={l} value={l}>{l}</option>)}</select>
        </label>
        <label className="text-xs text-slate-300"><T>{"Até"}</T>
          <select value={to} onChange={e => setTo(e.target.value as Level)} className={select}>{LEVELS.map(l => <option key={l} value={l}>{l}</option>)}</select>
        </label>
        <label className="text-xs text-slate-300"><T>{"Quantas aulas"}</T>
          <select value={count} onChange={e => setCount(Number(e.target.value))} className={select}>{[4, 6, 8, 10, 12].map(n => <option key={n} value={n}>{n} aulas</option>)}</select>
        </label>
        <label className="text-xs text-slate-300"><T>{"Frequência"}</T>
          <select value={frequency} onChange={e => setFrequency(e.target.value as Frequency)} className={select}>{FREQ.map(f => <option key={f.id} value={f.id}>{f.label}</option>)}</select>
        </label>
      </div>
      <label className="block text-xs text-slate-300"><T>{"Primeira aula"}</T>
        <input type="datetime-local" value={start} onChange={e => setStart(e.target.value)} className={select} />
      </label>
      {preview.items.length > 0 && (
        <ol className="max-h-40 space-y-1 overflow-y-auto rounded-xl bg-white/[0.04] p-2 text-xs text-slate-300">
          {preview.items.map((it, i) => <li key={it.scheduledAt}><span className="text-violet-200">{i + 1}.</span> {when(it.scheduledAt)} · {it.level}</li>)}
        </ol>
      )}
      {(error || preview.error) && <p role="alert" className="text-xs text-rose-200">{error || preview.error}</p>}
      <button type="button" disabled={busy || !preview.items.length} onClick={() => void create()} className="h-11 w-full rounded-xl bg-violet-600 text-sm font-semibold hover:bg-violet-500 disabled:opacity-50">
        {busy ? `Criando ${done}/${preview.items.length}...` : `Criar ${preview.items.length || ""} aulas na agenda`}
      </button>
      <p className="text-[11px] text-slate-400">Cada aula aparece na Agenda MYRYRA e no calendário do celular (se você conectou &quot;No celular&quot;). Com os avisos ligados, a MIKA avisa 15 minutos antes.</p>
    </section>
  );
}
