"use client";

import { T, useT } from "@/components/i18n";
import { useState } from "react";

type ProposalItem = { missionId: string; title: string; startsAt: string; endsAt: string };
type Unscheduled = { missionId: string; title: string; reason: "no_free_slot" | "after_target_date" };
type Proposal = { items: ProposalItem[]; unscheduled: Unscheduled[]; alreadyScheduled: number; horizonDays: number; timeZone?: string };
type BookingResult = { missionId: string; status: string };

const statusLabel: Record<string, string> = {
  scheduled: "Agendada",
  conflict: "Horário ocupado agora — gere uma nova proposta",
  already_scheduled: "Já estava na agenda",
  not_found: "Missão não está mais pendente",
  invalid_time: "Horário expirou — gere uma nova proposta",
  failed: "Não foi possível agendar",
};

function formatSlot(item: ProposalItem, timeZone?: string) {
  const options: Intl.DateTimeFormatOptions = { weekday: "short", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit", timeZone };
  return new Intl.DateTimeFormat("pt-BR", options).format(new Date(item.startsAt));
}

// "Meta → Agenda em 1 toque": the MIKA proposes, the user approves, then we book.
export default function JourneyAgendaPlanner({ journeyId }: { journeyId: string }) {
  const tx = useT();
  const [proposal, setProposal] = useState<Proposal | null>(null);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState<"propose" | "book" | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [results, setResults] = useState<BookingResult[] | null>(null);

  async function propose() {
    setBusy("propose"); setMessage(null); setResults(null);
    try {
      const response = await fetch(`/api/journeys/${encodeURIComponent(journeyId)}/agenda`, { cache: "no-store" });
      const data = await response.json().catch(() => null);
      if (!response.ok || !data) throw new Error(data?.error ?? "Não foi possível montar a proposta.");
      setProposal(data as Proposal);
      setSelected(new Set((data as Proposal).items.map(i => i.missionId)));
      if ((data as Proposal).items.length === 0)
        setMessage((data as Proposal).alreadyScheduled > 0 ? "Suas missões pendentes já estão na agenda." : "Não há missões pendentes para agendar.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Não foi possível montar a proposta.");
    } finally { setBusy(null); }
  }

  async function book() {
    if (!proposal || selected.size === 0) return;
    setBusy("book"); setMessage(null);
    try {
      const items = proposal.items.filter(i => selected.has(i.missionId)).map(i => ({ missionId: i.missionId, startsAt: i.startsAt }));
      const response = await fetch(`/api/journeys/${encodeURIComponent(journeyId)}/agenda`, {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ items }), cache: "no-store",
      });
      const data = await response.json().catch(() => null);
      if (!data || !Array.isArray(data.results)) throw new Error(data?.error ?? "Não foi possível agendar.");
      setResults(data.results as BookingResult[]);
      setMessage(data.scheduled > 0
        ? `${data.scheduled} ${data.scheduled === 1 ? "missão entrou" : "missões entraram"} na sua agenda. Na hora marcada, abra a Jornada e toque em Iniciar com a MIKA.`
        : "Nenhum horário foi agendado. Gere uma nova proposta.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Não foi possível agendar.");
    } finally { setBusy(null); }
  }

  function toggle(id: string) {
    setSelected(old => { const next = new Set(old); if (next.has(id)) next.delete(id); else next.add(id); return next; });
  }

  const resultFor = (id: string) => results?.find(r => r.missionId === id);

  return (
    <section aria-label={tx("Colocar missões na agenda")} className="mt-5 rounded-2xl border border-violet-400/30 bg-violet-950/40 p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-sm font-semibold text-white"><T>{"Meta → Agenda em 1 toque"}</T></p>
          <p className="text-xs text-violet-200"><T>{"A MIKA encontra um horário livre por dia para cada missão. Nada é marcado sem a sua confirmação."}</T></p>
        </div>
        <button type="button" disabled={!!busy} onClick={() => void propose()} className="rounded-lg bg-violet-600 px-4 py-2 text-xs font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50">
          {busy === "propose" ? "Procurando horários..." : proposal ? "Gerar nova proposta" : "Colocar na minha agenda"}
        </button>
      </div>

      {proposal && proposal.items.length > 0 && (
        <div className="mt-4 space-y-2">
          <ul className="space-y-2">
            {proposal.items.map(item => {
              const result = resultFor(item.missionId);
              return (
                <li key={item.missionId} className="flex items-start gap-3 rounded-xl border border-white/10 bg-white/5 px-3 py-2">
                  <input type="checkbox" aria-label={`Agendar ${item.title}`} className="mt-1" disabled={!!results || !!busy}
                    checked={selected.has(item.missionId)} onChange={() => toggle(item.missionId)} />
                  <div className="min-w-0 flex-1">
                    <p className="text-sm text-slate-100">{item.title}</p>
                    <p className="text-xs text-violet-200">{formatSlot(item, proposal.timeZone)} · 20 min</p>
                    {result && <p className={`text-xs ${result.status === "scheduled" ? "text-emerald-300" : "text-amber-300"}`}>{statusLabel[result.status] ?? statusLabel.failed}</p>}
                  </div>
                </li>
              );
            })}
          </ul>
          {!results && (
            <button type="button" disabled={!!busy || selected.size === 0} onClick={() => void book()} className="rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50">
              {busy === "book" ? "Agendando..." : `Confirmar ${selected.size} ${selected.size === 1 ? "horário" : "horários"}`}
            </button>
          )}
        </div>
      )}

      {proposal && proposal.unscheduled.length > 0 && (
        <p className="mt-3 text-xs text-slate-300">
          {proposal.unscheduled.some(u => u.reason === "after_target_date")
            ? "Algumas missões não cabem antes do prazo da jornada. Considere replanejar ou ajustar o prazo."
            : `Sem horário livre para ${proposal.unscheduled.length} ${proposal.unscheduled.length === 1 ? "missão" : "missões"} nos próximos ${proposal.horizonDays} dias. Gere uma nova proposta depois de agendar estas.`}
        </p>
      )}
      {message && <p role="status" className="mt-3 text-xs text-violet-100"><T>{message}</T></p>}
    </section>
  );
}
