"use client";
import { useVyraNavigation } from "./vyra-module-context";
import FeatureHint from "./feature-hint";

import { useState } from "react";
import { getCloudPlans } from "@/lib/plan-cloud";
import { getCloudAvailability } from "@/lib/cloud-availability";
import { getCloudTasksForScheduling } from "@/lib/cloud-task-scheduling";
import { calculateAvailability, type TimeInterval } from "@/lib/availability-engine";

type GoogleBusyEvent = {
  start: string | null;
  end: string | null;
  transparency?: string | null;
  status?: string | null;
  selfResponseStatus?: string | null;
};
type GoogleEventsResponse = { connected: boolean; events?: GoogleBusyEvent[] };

function parseGoogleTime(value: string | null): Date | null {
  if (!value) return null;
  // Date-only Google events are all-day and have an exclusive end date.
  const parsed = new Date(/^\d{4}-\d{2}-\d{2}$/.test(value) ? value + "T00:00:00" : value);
  return Number.isFinite(parsed.getTime()) ? parsed : null;
}

async function getGoogleBusyIntervals(): Promise<TimeInterval[]> {
  const response = await fetch("/api/google/events", { cache: "no-store" });
  if (!response.ok) throw new Error("Não foi possível verificar o Google Calendar. A disponibilidade não pode ser confirmada.");
  const data: GoogleEventsResponse = await response.json();
  if (!data.connected) return [];
  if (!Array.isArray(data.events)) throw new Error("A lista de eventos Google está indisponível.");
  return data.events.flatMap((event) => {
    if (event.status === "cancelled" || event.transparency === "transparent" || event.selfResponseStatus === "declined") return [];
    const start = parseGoogleTime(event.start);
    const end = parseGoogleTime(event.end);
    return start && end && end.getTime() > start.getTime() ? [{ start, end }] : [];
  });
}

type Candidate = { id: string | null; title: string; priority: string; dueDate: string | null; duration: number | null; score: number };
type Suggestion = { task: Candidate; freeMinutes: number; availableUntil: Date | null; fits: boolean };

function rank(task: Omit<Candidate, "score">): number {
  const priority = task.priority === "Alta" ? 30 : task.priority === "Média" ? 20 : 10;
  if (!task.dueDate) return priority;
  const due = new Date(task.dueDate.slice(0, 10) + "T12:00:00");
  if (Number.isNaN(due.getTime())) return priority;
  const today = new Date();
  const todayLocal = new Date(today.getFullYear(), today.getMonth(), today.getDate(), 12);
  const days = Math.round((due.getTime() - todayLocal.getTime()) / 86400000);
  return priority + (days < 0 ? 40 : days <= 1 ? 25 : days <= 3 ? 15 : 0);
}

export default function WhatNow() {
  const { navigateTo } = useVyraNavigation();
  const [loading, setLoading] = useState(false);
  const [suggestion, setSuggestion] = useState<Suggestion | null>(null);
  const [error, setError] = useState("");

  async function recommend() {
    setLoading(true);
    setError("");
    setSuggestion(null);
    try {
      const [plans, availability, scheduling, googleBusy] = await Promise.all([
        getCloudPlans(), getCloudAvailability(new Date(), 1), getCloudTasksForScheduling(), getGoogleBusyIntervals(),
      ]);
      const durationById = new Map(scheduling.ready.map((task) => [task.id, task.durationMinutes]));
      const pending: Candidate[] = plans.flatMap((plan) => plan.tasks)
        .filter((task) => !task.completed)
        .map((task) => {
          const base = { id: task.id ?? null, title: task.title, priority: task.priority,
            dueDate: task.dueDate, duration: task.id ? durationById.get(task.id) ?? null : null };
          return { ...base, score: rank(base) };
        });
      if (!pending.length) {
        setError("Nenhuma tarefa pendente encontrada nos planos salvos.");
        return;
      }
      const now = new Date();
      const slots = availability.flatMap((day) => day.available.flatMap(
        (interval) => calculateAvailability(interval, googleBusy).available
      ))
        .map((interval) => ({ start: new Date(Math.max(interval.start.getTime(), now.getTime())), end: interval.end }))
        .filter((interval) => interval.end.getTime() > interval.start.getTime())
        .sort((a, b) => a.start.getTime() - b.start.getTime());
      const active = slots.find((slot) => slot.start.getTime() <= now.getTime() && slot.end.getTime() > now.getTime());
      const freeMinutes = active ? Math.floor((active.end.getTime() - now.getTime()) / 60000) : 0;
      const sorted = pending.sort((a, b) => b.score - a.score);
      const fitting = active ? sorted.find((task) => task.duration !== null && task.duration <= freeMinutes) : undefined;
      const task = fitting ?? sorted[0];
      setSuggestion({ task, freeMinutes, availableUntil: active?.end ?? null,
        fits: Boolean(fitting) });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Não foi possível analisar suas prioridades.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <section className="rounded-xl border border-violet-500/30 bg-slate-900 p-5 text-white">
      <FeatureHint label="MYRYRA · WHAT NOW? 2.0" title="Seu próximo passo" description="Ajuda a escolher qual tarefa merece atenção agora com base no seu planejamento." tip="Use a recomendação como orientação, não como obrigação." />
      <h3 className="mt-2 text-xl font-semibold">Qual é o próximo passo?</h3>
      <p className="mt-2 text-sm text-slate-300">Recomendação por prioridade, prazo, duração e disponibilidade MYRYRA. Nenhuma tarefa é iniciada automaticamente.</p>
      <button type="button" onClick={() => void recommend()} disabled={loading}
        className="mt-4 rounded-lg bg-violet-600 px-4 py-2 font-semibold hover:bg-violet-500 disabled:opacity-50">
        {loading ? "Analisando..." : "O que fazer agora?"}
      </button>
      {error && <p role="status" className="mt-3 text-sm text-amber-300">{error}</p>}
      {suggestion && (
        <div className="mt-4 rounded-lg border border-slate-700 bg-slate-800 p-4">
          <p className="text-xs text-violet-300">{suggestion.fits ? "Tarefa que cabe no tempo disponível" : "Sua maior prioridade pendente"}</p>
          <p className="mt-2 font-semibold">{suggestion.task.title}</p>
          <p className="mt-1 text-sm text-slate-300">
            Prioridade: {suggestion.task.priority}
            {suggestion.task.dueDate ? " · Prazo: " + suggestion.task.dueDate.slice(0, 10) : " · Sem prazo"}
            {suggestion.task.duration ? ` · Duração: ${suggestion.task.duration} min` : " · Duração não informada"}
          </p>
          <p className="mt-2 text-sm text-violet-200">
            {suggestion.availableUntil ? `${suggestion.freeMinutes} min livres agora, até ${suggestion.availableUntil.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}.` :
              "Nenhuma janela livre de planejamento neste momento."}
          </p>
          {!suggestion.task.duration
            ? <p className="mt-2 text-xs text-amber-200">Falta informar quanto tempo esta tarefa leva. <button type="button" onClick={() => navigateTo("vyra-scheduling")} className="min-h-9 font-semibold underline">Informar a duração</button></p>
            : !suggestion.fits && <p className="mt-2 text-xs text-amber-200">Esta tarefa não cabe no tempo livre de agora. <button type="button" onClick={() => navigateTo("vyra-scheduling")} className="min-h-9 font-semibold underline">Ver horários ou ajustar a duração</button></p>}
          <p className="mt-2 text-xs text-slate-400">Considera compromissos bloqueantes da MYRYRA e dos calendários Google selecionados, quando conectados. Eventos Google são consultados somente para leitura.</p>
        </div>
      )}
    </section>
  );
}
