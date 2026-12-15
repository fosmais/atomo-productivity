"use client";

import { T, useT } from "@/components/i18n";
import { useEffect, useState } from "react";

type Analysis = {
  status: "done" | "no_deadline" | "overdue" | "insufficient_data" | "on_track" | "tight" | "unrealistic";
  remaining: number;
  observedPerWeek: number | null;
  requiredPerWeek: number | null;
  suggestedTargetDate: string | null;
  explanation: string;
};

const badge: Record<Analysis["status"], { label: string; tone: string }> = {
  done: { label: "Concluída", tone: "bg-emerald-500/20 text-emerald-200" },
  on_track: { label: "No ritmo", tone: "bg-emerald-500/20 text-emerald-200" },
  tight: { label: "Apertado", tone: "bg-amber-500/20 text-amber-200" },
  unrealistic: { label: "Prazo irreal", tone: "bg-red-500/20 text-red-200" },
  overdue: { label: "Prazo vencido", tone: "bg-red-500/20 text-red-200" },
  no_deadline: { label: "Sem prazo", tone: "bg-slate-500/20 text-slate-200" },
  insufficient_data: { label: "Medindo seu ritmo", tone: "bg-violet-500/20 text-violet-200" },
};

const brDate = (ymd: string) => ymd.split("-").reverse().join("/");

// Plano Realista (E5): the MIKA explains the gap between real pace and the
// deadline and suggests a reachable date. The deadline changes only on confirmation.
export default function JourneyPacePanel({ journeyId, title, onTargetDateChanged }: {
  journeyId: string;
  title: string;
  onTargetDateChanged: (targetDate: string) => void;
}) {
  const tx = useT();
  const [analysis, setAnalysis] = useState<Analysis | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [reload, setReload] = useState(0);

  useEffect(() => {
    let alive = true;
    fetch(`/api/journeys/${encodeURIComponent(journeyId)}/pace`, { cache: "no-store" })
      .then(r => (r.ok ? r.json() : null))
      .then(data => { if (alive && data?.analysis) setAnalysis(data.analysis as Analysis); })
      .catch(() => {});
    return () => { alive = false; };
  }, [journeyId, reload]);

  async function applySuggestion() {
    if (!analysis?.suggestedTargetDate) return;
    setBusy(true); setMessage(null);
    try {
      const response = await fetch(`/api/journeys/${encodeURIComponent(journeyId)}`, {
        method: "PATCH", headers: { "Content-Type": "application/json" }, cache: "no-store",
        body: JSON.stringify({ title, targetDate: analysis.suggestedTargetDate }),
      });
      const data = await response.json().catch(() => null);
      if (!response.ok) throw new Error(data?.error ?? "Não foi possível ajustar o prazo.");
      onTargetDateChanged(analysis.suggestedTargetDate);
      setMessage(`Prazo ajustado para ${brDate(analysis.suggestedTargetDate)}.`);
      setReload(n => n + 1);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Não foi possível ajustar o prazo.");
    } finally { setBusy(false); }
  }

  if (!analysis || analysis.status === "done") return null;
  const b = badge[analysis.status];
  const canSuggest = !!analysis.suggestedTargetDate && ["tight", "unrealistic", "overdue", "no_deadline"].includes(analysis.status);

  return (
    <section aria-label={tx("Plano realista")} className="mt-5 rounded-2xl border border-sky-400/30 bg-sky-950/20 p-4">
      <div className="flex flex-wrap items-center gap-2">
        <p className="text-sm font-semibold text-white"><T>{"Plano realista da MIKA"}</T></p>
        <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${b.tone}`}>{b.label}</span>
      </div>
      <p className="mt-2 text-xs leading-5 text-slate-200">{analysis.explanation}</p>
      {(analysis.observedPerWeek !== null || analysis.requiredPerWeek !== null) && (
        <p className="mt-1 text-[11px] text-sky-200">
          {analysis.observedPerWeek !== null ? `Seu ritmo: ${analysis.observedPerWeek}/semana` : "Seu ritmo: em medição"}
          {analysis.requiredPerWeek !== null ? ` · O prazo pede: ${analysis.requiredPerWeek}/semana` : ""}
          {` · Restam ${analysis.remaining}`}
        </p>
      )}
      {canSuggest && (
        <button type="button" disabled={busy} onClick={() => void applySuggestion()}
          className="mt-3 rounded-lg bg-sky-600 px-4 py-2 text-xs font-semibold text-white disabled:opacity-50">
          {busy ? "Ajustando..." : `Usar prazo sugerido (${brDate(analysis.suggestedTargetDate!)})`}
        </button>
      )}
      {message && <p role="status" className="mt-2 text-xs text-sky-100"><T>{message}</T></p>}
    </section>
  );
}
