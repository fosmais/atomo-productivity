"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useT } from "@/components/i18n";
type SavedJourneySummary = { id: string; title: string; status: string; target_date: string | null };
import { createJourneyDraft, type JourneyDraft } from "@/lib/journey/create-journey-draft";
import { dreamBySlug, MONEY_DREAMS } from "@/lib/dreams/catalog";
import { stepTitle } from "@/lib/journey/step-title";
import { isStudyGoal } from "@/lib/journey/study-links";
import TimeMachineCard from "./time-machine-card";
import QuickPiggy from "@/components/quick-piggy";

const WHEN_CHIPS = [
  { label: "1 mês", months: 1 }, { label: "3 meses", months: 3 }, { label: "6 meses", months: 6 }, { label: "1 ano", months: 12 }, { label: "Sem data", months: 0 },
];
const PACE_CHIPS: { label: string; days: number; monthly?: boolean }[] = [
  { label: "1 dia", days: 1 }, { label: "3 dias", days: 3 }, { label: "5 dias", days: 5 }, { label: "Todo dia", days: 7 }, { label: "1x por mês (guardar dinheiro)", days: 1, monthly: true },
];
function monthsFromNow(months: number): string {
  const d = new Date(); d.setMonth(d.getMonth() + months);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export default function MikaJourneyPlanner() {
  const [title, setTitle] = useState("");
  const [justCreated, setJustCreated] = useState(false);
  const [context, setContext] = useState("");
  const [targetDate, setTargetDate] = useState("");
  const [days, setDays] = useState(3);
  // "1x por mês" (e.g. guardar dinheiro para uma viagem): one block of missions per month.
  const [monthly, setMonthly] = useState(false);
  const [draft, setDraft] = useState<JourneyDraft | null>(null);
  const [useAI, setUseAI] = useState(true);
  const [step, setStep] = useState(0);
  const [customDate, setCustomDate] = useState(false);
  const tx = useT();
  const [snapshotId, setSnapshotId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const submittingRef = useRef(false);
  const confirmationKeyRef = useRef<string | null>(null);
  const [message, setMessage] = useState("");
  const [saved, setSaved] = useState(false);
  const [journeys, setJourneys] = useState<SavedJourneySummary[]>([]);
  const [loadingJourneys, setLoadingJourneys] = useState(true);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [missions, setMissions] = useState<{ id: string; title: string; status: string }[]>([]);
  const [missionBusy, setMissionBusy] = useState<string | null>(null);
  const [missionLoading, setMissionLoading] = useState(false);
  const [editingJourney, setEditingJourney] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState("");
  const [editDate, setEditDate] = useState("");
  const [journeyBusy, setJourneyBusy] = useState<string | null>(null);

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  async function readApiJson(response: Response, action: string): Promise<Record<string, any>> {
    const contentType = response.headers.get("content-type") ?? "";
    if (!contentType.toLowerCase().includes("application/json")) {
      throw new Error(response.redirected || response.status === 401 || response.status === 403 ? "Sua sessão precisa ser renovada. Entre novamente na MYRYRA e tente criar a jornada." : action + ": o serviço retornou uma resposta inesperada (HTTP " + response.status + "). Tente novamente em instantes.");
    }
    let payload: unknown;
    try { payload = await response.json(); }
    catch { throw new Error(action + ": resposta JSON inválida."); }
    if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
      throw new Error(action + ": resposta inesperada do servidor.");
    }
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    return payload as Record<string, any>;
  }

  async function openJourney(id: string) {
    if (expandedId === id) { setExpandedId(null); return; }
    setMissionLoading(true);
    setExpandedId(id);
    setMissions([]);
    try {
      const response = await fetch("/api/journeys/" + encodeURIComponent(id), { cache: "no-store" });
      const payload = await readApiJson(response, "Não foi possível processar a jornada");
      if (!response.ok) throw new Error(payload.error || "Falha ao consultar missões.");
      if (!Array.isArray(payload.missions)) throw new Error("A jornada não retornou uma lista válida de missões. Tente novamente.");
      setMissions(payload.missions);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Falha ao consultar missões.");
      setExpandedId(null);
    } finally {
      setMissionLoading(false);
    }
  }

  async function toggleMission(id: string, status: string) {
    if (!expandedId || missionBusy) return;
    setMissionBusy(id);
    setMessage("");
    try {
      const response = await fetch("/api/journeys/" + encodeURIComponent(expandedId) +
        "/missions/" + encodeURIComponent(id), {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: status === "completed" ? "pending" : "completed" }),
      });
      const payload = await readApiJson(response, "Não foi possível processar a jornada");
      if (!response.ok) throw new Error(payload.error || "Falha ao atualizar missão.");
      setMissions((current) => current.map((mission) =>
        mission.id === id ? { ...mission, status: payload.mission.status } : mission));
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Falha ao atualizar missão.");
    } finally {
      setMissionBusy(null);
    }
  }

  async function toggleJourneyPause(id: string, status: string) {
    if (journeyBusy || (status !== "active" && status !== "paused")) return;
    setJourneyBusy(id);
    setMessage("");
    try {
      const response = await fetch("/api/journeys/" + encodeURIComponent(id), {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: status === "active" ? "paused" : "active" }),
      });
      const payload = await readApiJson(response, "Não foi possível alterar o estado da meta");
      if (!response.ok) throw new Error(payload.error || "Falha ao atualizar a meta.");
      setMessage(status === "active" ? "Jornada pausada. Seu progresso foi preservado." : "Jornada retomada de onde parou.");
      await refreshJourneys();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Falha ao atualizar a meta.");
    } finally {
      setJourneyBusy(null);
    }
  }

  async function changeJourneyStatus(id: string, status: "active" | "paused") {
    if (journeyBusy) return;
    setJourneyBusy(id);
    setMessage("");
    try {
      const response = await fetch("/api/journeys/" + encodeURIComponent(id), {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      });
      const payload = await readApiJson(response, "Não foi possível alterar o status da meta");
      if (!response.ok) throw new Error(payload.error || "Falha ao alterar o status da meta.");
      setMessage(status === "paused" ? "Meta pausada. Seu progresso foi preservado." : "Meta retomada. Seu progresso foi preservado.");
      await refreshJourneys();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Falha ao alterar o status da meta.");
    } finally {
      setJourneyBusy(null);
    }
  }

  async function changeSavedJourney(id: string, archive: boolean) {
    if (journeyBusy) return;
    if (archive && !window.confirm("Remover esta meta da lista? O histórico e os MYRAs serão preservados.")) return;
    setJourneyBusy(id);
    setMessage("");
    try {
      const response = await fetch("/api/journeys/" + encodeURIComponent(id), {
        method: archive ? "DELETE" : "PATCH",
        ...(archive ? {} : { headers: { "Content-Type": "application/json" }, body: JSON.stringify({ title: editTitle, targetDate: editDate || null }) }),
      });
      const payload = await readApiJson(response, "Não foi possível atualizar a meta");
      if (!response.ok) throw new Error(payload.error || "Falha ao atualizar meta.");
      setMessage(payload.message || "Meta atualizada.");
      setEditingJourney(null);
      if (archive && expandedId === id) { setExpandedId(null); setMissions([]); }
      await refreshJourneys();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Falha ao atualizar meta.");
    } finally {
      setJourneyBusy(null);
    }
  }

  async function refreshJourneys(afterSave = false) {
    try {
      const response = await fetch("/api/journeys", { cache: "no-store" });
      if (!response.ok) throw new Error("Falha ao carregar jornadas");
      const payload = await readApiJson(response, "Não foi possível processar a jornada");
      setJourneys(payload.journeys);
    } catch {
      setMessage(afterSave ? "Jornada salva com sucesso. Não foi possível atualizar a lista; recarregue a página para visualizar." : "Não foi possível carregar suas jornadas.");
    } finally {
      setLoadingJourneys(false);
    }
  }

  useEffect(() => {
    let active = true;
    fetch("/api/journeys", { cache: "no-store" })
      .then(async (response) => {
        if (!response.ok) throw new Error("Falha ao carregar jornadas");
        return readApiJson(response, "Não foi possível carregar as jornadas");
      })
      .then((payload) => { if (active) setJourneys(payload.journeys); })
      .catch(() => { if (active) setMessage("Não foi possível carregar suas jornadas."); })
      .finally(() => { if (active) setLoadingJourneys(false); });
    return () => { active = false; };
  }, []);

  // Goal chips on the Journey page prefill the objective (first-win onboarding).
  useEffect(() => {
    function onPrefill(event: Event) {
      const detail = (event as CustomEvent<{ goal?: unknown; context?: unknown }>).detail;
      const goal = detail?.goal;
      if (typeof goal !== "string" || !goal.trim()) return;
      setTitle(goal.trim().slice(0, 120));
      setStep(1);
      // A "Sonho do Brasil" brings what the MIKA should cover; the AI plan uses it.
      if (typeof detail?.context === "string" && detail.context.trim()) { setContext(detail.context.trim().slice(0, 800)); setUseAI(true); }
      confirmationKeyRef.current = null;
      setDraft(null); setSnapshotId(null); setSaved(false); setMessage(""); setJustCreated(false);
      requestAnimationFrame(() => document.getElementById("journey-goal-input")?.focus());
    }
    window.addEventListener("myryra:prefill-goal", onPrefill);
    return () => window.removeEventListener("myryra:prefill-goal", onPrefill);
  }, []);

  // "Montar meu plano" from the MIKA chat lands here as /journey?goal=...:
  // open the creation section, fill the dream and start the preview right away.
  const autoGoalRef = useRef<string | null>(null);
  useEffect(() => {
    const url = new URL(window.location.href);
    const dream = dreamBySlug(url.searchParams.get("dream"));
    const goal = (dream?.label ?? url.searchParams.get("goal"))?.trim().slice(0, 120);
    if (!goal) return;
    url.searchParams.delete("goal"); url.searchParams.delete("dream");
    const anchor = document.getElementById("journey-create") ? "journey-create" : "journey-create-details";
    url.hash = anchor;
    window.history.replaceState(window.history.state, "", url.toString());
    window.dispatchEvent(new HashChangeEvent("hashchange"));
    autoGoalRef.current = goal;
    queueMicrotask(() => {
      setTitle(goal);
      if (dream) { setContext(dream.context.slice(0, 800)); setUseAI(true); }
      confirmationKeyRef.current = null;
      setDraft(null); setSnapshotId(null); setSaved(false); setJustCreated(false);
      setMessage("A MIKA está montando o seu plano...");
    });
    const t = window.setTimeout(() => document.getElementById(anchor)?.scrollIntoView({ behavior: "smooth", block: "start" }), 300);
    return () => window.clearTimeout(t);
  }, []);
  useEffect(() => {
    if (!autoGoalRef.current || title !== autoGoalRef.current) return;
    autoGoalRef.current = null;
    queueMicrotask(() => { void submit(false); });
  });

  async function submit(confirm: boolean) {
    if (submittingRef.current || (confirm && saved)) return;
    submittingRef.current = true;
    setBusy(true);
    setMessage("");
    if (confirm && !confirmationKeyRef.current) confirmationKeyRef.current = crypto.randomUUID();
    // The AI writes weekly plans of any length (up to a year); "1x por mês" keeps the automatic model.
    const aiForThis = useAI && !monthly;
    try {
      const response = await fetch(confirm ? "/api/journeys/confirm" : aiForThis ? "/api/journeys/ai-preview" : "/api/journeys/draft", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title, ...(aiForThis && !confirm && context.trim() ? { context: context.trim() } : {}), ...(targetDate ? { targetDate } : {}),
          weeklyAvailabilityDays: days, ...(monthly ? { cadence: "monthly" } : {}),
          ...(confirm ? { confirmed: true, confirmationKey: confirmationKeyRef.current, plannedOn: draft?.plannedOn, ...(snapshotId ? { snapshotId } : {}) } : {}),
        }),
      });
      // An AI endpoint can fail with an HTML error page. Recover to the basic
      // draft only when the AI preview failed; never retry confirmation writes.
      const isJson = (response.headers.get("content-type") ?? "").toLowerCase().includes("application/json");
      const aiUnavailable = !confirm && aiForThis && (!isJson || response.status >= 500 || response.status === 429 || response.status === 400);
      if (!confirm && !isJson) {
        const localDraft = createJourneyDraft({ title, ...(targetDate ? { targetDate } : {}), weeklyAvailabilityDays: days, ...(monthly ? { cadence: "monthly" as const } : {}) });
        setDraft(localDraft);
        setSnapshotId(null);
        setSaved(false);
        setMessage("Prévia básica criada no dispositivo. O servidor não respondeu em JSON; para salvar, sua sessão precisa estar válida.");
        return;
      }
      let payload = aiUnavailable ? {} : await readApiJson(response, "Não foi possível processar a jornada");
      // A falha da IA não pode impedir o usuário de criar uma jornada básica.
      if (aiUnavailable) {
        const fallback = await fetch("/api/journeys/draft", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ title, ...(targetDate ? { targetDate } : {}), weeklyAvailabilityDays: days, ...(monthly ? { cadence: "monthly" as const } : {}) }),
        });
        if (!(fallback.headers.get("content-type") ?? "").toLowerCase().includes("application/json")) {
          const localDraft = createJourneyDraft({ title, ...(targetDate ? { targetDate } : {}), weeklyAvailabilityDays: days, ...(monthly ? { cadence: "monthly" as const } : {}) });
          setDraft(localDraft);
          setSnapshotId(null);
          setSaved(false);
          setMessage("Prévia básica preparada no dispositivo porque o servidor de prévias não respondeu corretamente. A confirmação ainda depende de sua sessão.");
          return;
        }
        const fallbackPayload = await readApiJson(fallback, "Não foi possível criar a prévia alternativa");
        if (fallback.ok) {
          setDraft(fallbackPayload.draft);
          setSnapshotId(null);
          setSaved(false);
          setMessage("A personalização com IA está temporariamente indisponível. Preparamos uma jornada automática para você revisar e salvar agora.");
          return;
        }
        payload = fallbackPayload;
        if (fallback.status === 429) {
          setMessage("A criação automática está temporariamente ocupada. Aguarde um instante e tente novamente.");
          return;
        }
        throw new Error(payload.error || "Não foi possível criar a jornada automática.");
      }
      if (!response.ok) {
        if (response.status === 429) {
          const retrySeconds = Number(response.headers.get("Retry-After"));
          const wait = Number.isFinite(retrySeconds) && retrySeconds > 0
            ? ` Tente novamente em aproximadamente ${Math.ceil(retrySeconds / 60)} minuto(s).`
            : " Aguarde antes de tentar novamente.";
          throw new Error((payload.error || "Limite de requisições atingido.") + wait);
        }
        throw new Error(payload.error || "Não foi possível processar sua jornada.");
      }
      if (confirm) {
        if (typeof payload.journey?.id !== "string") throw new Error("A jornada foi salva, mas não foi possível identificá-la. Atualize a página para encontrá-la.");
        setSaved(true);
        setJustCreated(true);
        setMessage("");
        window.dispatchEvent(new CustomEvent("myryra:journey-created", { detail: { journeyId: payload.journey.id } }));
        await refreshJourneys(true);
      } else {
        setDraft(payload.draft);
        setSnapshotId(typeof payload.snapshotId === "string" ? payload.snapshotId : null);
        setSaved(false);
        if (monthly) setMessage("Plano mensal: um bloco de missões por mês (com a parcela do cofrinho quando for um sonho de dinheiro). Revise e salve.");
      }
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Ocorreu um erro.");
    } finally {
      submittingRef.current = false;
      setBusy(false);
    }
  }

  function resetDraft() {
    setJustCreated(false);
    confirmationKeyRef.current = null;
    setDraft(null);
    setSnapshotId(null);
    setSaved(false);
    setMessage("");
  }

  // Primeiro minuto: a money dream that just became a journey offers its cofrinho right away.
  const moneyDream = MONEY_DREAMS.find(d => d.label.toLowerCase() === title.trim().toLowerCase()) ?? null;
  return (
    <section className="rounded-2xl border border-violet-400/25 bg-slate-900/75 p-4 text-white" aria-label="Minha jornada com a MIKA">
      <h3 className="text-lg font-semibold">{tx("Sua trilha inteligente")}</h3>
      <p className="mt-1 text-sm text-slate-300">{tx("3 perguntas rápidas. A MIKA monta o plano e você revisa.")}</p>
      {!draft && (
        <form className="mt-4" onSubmit={(event) => { event.preventDefault(); if (busy) return; if (step < 2) setStep(step + 1); else void submit(false); }}>
          {/* One question per screen, with taps instead of typing (user feedback: the old form was too heavy). */}
          <div className="flex items-center gap-2" aria-label={tx("Passo {n} de 3", { n: step + 1 })}>
            {[0, 1, 2].map(i => <span key={i} className={`h-1.5 flex-1 rounded-full ${i <= step ? "bg-violet-400" : "bg-white/10"}`} />)}
            <span className="shrink-0 text-xs text-slate-400">{tx("Passo {n} de 3", { n: step + 1 })}</span>
          </div>
          {step === 0 && (
            <div className="mt-4">
              <label htmlFor="journey-goal-input" className="block text-base font-semibold">{tx("Qual é o seu sonho?")}</label>
              <input id="journey-goal-input" required maxLength={120} value={title} onChange={(e) => { setTitle(e.target.value); resetDraft(); }} autoComplete="off"
                placeholder={tx("Ex.: correr 10 km, falar inglês, juntar R$ 5 mil")} className="mt-2 h-12 w-full rounded-xl border border-white/20 bg-slate-950 px-4 text-base text-white" />
            </div>
          )}
          {step === 1 && (
            <fieldset className="mt-4">
              <legend className="text-base font-semibold">{tx("Pra quando?")}</legend>
              <div className="mt-2 flex flex-wrap gap-2">
                {WHEN_CHIPS.map(c => {
                  const value = c.months ? monthsFromNow(c.months) : "";
                  const on = targetDate === value && (c.months > 0 || !customDate);
                  return <button key={c.label} type="button" aria-pressed={on} onClick={() => { setTargetDate(value); setCustomDate(false); resetDraft(); }}
                    className={`min-h-11 rounded-full border px-4 text-sm ${on ? "border-violet-300 bg-violet-600 text-white" : "border-white/20 text-slate-200 hover:bg-white/10"}`}>{tx(c.label)}</button>;
                })}
                <button type="button" aria-pressed={customDate} onClick={() => setCustomDate(true)} className={`min-h-11 rounded-full border px-4 text-sm ${customDate ? "border-violet-300 bg-violet-600 text-white" : "border-white/20 text-slate-200 hover:bg-white/10"}`}>📅 {tx("Escolher data")}</button>
              </div>
              {customDate && <input type="date" aria-label={tx("Data-alvo")} value={targetDate} onChange={(e) => { setTargetDate(e.target.value); resetDraft(); }} className="mt-3 h-12 w-full rounded-xl border border-white/20 bg-slate-950 px-3 text-white" />}
            </fieldset>
          )}
          {step === 2 && (
            <fieldset className="mt-4">
              <legend className="text-base font-semibold">{tx("Quantos dias por semana você consegue?")}</legend>
              <div className="mt-2 flex flex-wrap gap-2">
                {PACE_CHIPS.map(c => {
                  const on = c.monthly ? monthly : !monthly && days === c.days;
                  return <button key={c.label} type="button" aria-pressed={on} onClick={() => { setMonthly(!!c.monthly); setDays(c.days); resetDraft(); }}
                    className={`min-h-11 rounded-full border px-4 text-sm ${on ? "border-violet-300 bg-violet-600 text-white" : "border-white/20 text-slate-200 hover:bg-white/10"}`}>{tx(c.label)}</button>;
                })}
              </div>
              <details className="mt-4 text-sm">
                <summary className="cursor-pointer text-slate-300">{tx("Quer contar mais? (opcional)")}</summary>
                <textarea rows={3} maxLength={800} value={context} onChange={(e) => { setContext(e.target.value); setUseAI(true); resetDraft(); }}
                  placeholder={tx("Ex.: sou iniciante, tenho 30 minutos por dia e quero aprender para uma viagem.")} aria-label={tx("Meu contexto (opcional)")}
                  className="mt-2 w-full resize-y rounded-xl border border-white/20 bg-slate-950 p-3 text-white" />
                <label className="mt-2 flex items-center gap-2 text-slate-200">
                  <input type="checkbox" checked={useAI} onChange={(e) => { setUseAI(e.target.checked); resetDraft(); }} disabled={busy} />
                  {tx("Personalizar com a MIKA (IA)")}
                </label>
              </details>
              <p className="mt-3 text-xs text-amber-200">🪙 {tx("Cada missão concluída vale +10 MYRAs. A primeira cabe no seu dia de hoje.")}</p>
            </fieldset>
          )}
          <div className="mt-5 flex items-center gap-2">
            {step > 0 && <button type="button" onClick={() => setStep(step - 1)} disabled={busy} className="min-h-12 rounded-xl border border-white/20 px-4 text-sm">← {tx("Voltar")}</button>}
            <button type="submit" disabled={busy || (step === 0 && !title.trim())} className="min-h-12 flex-1 rounded-xl bg-violet-600 px-4 font-semibold disabled:opacity-50">
              {busy ? tx("A MIKA está escrevendo seu plano...") : step < 2 ? `${tx("Próximo")} →` : `✨ ${tx("Montar meu plano")}`}
            </button>
          </div>
        </form>
      )}
      {draft && !saved && <div className="mt-4 space-y-3 rounded-xl border border-white/15 p-3">
        <p className="font-semibold">{draft.title} · {draft.weeks === 1 ? tx("1 semana") : tx("{n} semanas", { n: draft.weeks })}</p>
        <p className="text-xs text-slate-300">{snapshotId ? "Proposta personalizada pela MIKA. Prévia válida por 15 minutos; revise antes de confirmar." : "Proposta inicial automática, ainda não personalizada por IA. Revise antes de confirmar."}</p>
        {draft.note && <p className="rounded-lg border border-amber-300/30 bg-amber-400/10 p-3 text-sm text-amber-50">💬 {draft.note}</p>}
        <div className="max-h-96 space-y-3 overflow-auto pr-1 text-sm">
          {[...new Set(draft.missions.map(m => m.week))].map(week => (
            <div key={week}>
              <p className="text-xs font-bold uppercase tracking-wider text-violet-200">{monthly ? tx("Mês {n}", { n: Math.floor((week - 1) / 4) + 1 }) : tx("Semana {n}", { n: week })}</p>
              <ul className="mt-1 space-y-1.5">
                {draft.missions.filter(m => m.week === week).map(m => <li key={m.id} className="flex gap-2"><span aria-hidden="true" className="text-violet-300">◆</span><span className="min-w-0">{stepTitle(m.title)}</span></li>)}
              </ul>
            </div>
          ))}
        </div>
        {isStudyGoal(draft.title) && <p className="text-xs text-emerald-200">📚 {tx("Cada missão vem com aula da MIKA, vídeos e material para ler.")}</p>}
        <TimeMachineCard daysPerWeek={days} monthly={monthly} targetDate={targetDate} />
        <div className="flex flex-wrap gap-2">
          <button type="button" disabled={busy} onClick={() => void submit(true)}
            className="min-h-12 flex-1 rounded-xl bg-violet-600 px-4 font-semibold disabled:opacity-50">
            {busy ? tx("Salvando...") : `✨ ${tx("Começar hoje")}`}
          </button>
          <button type="button" disabled={busy} onClick={() => { resetDraft(); setStep(0); }}
            className="rounded-lg border border-white/30 px-4 py-2">{tx("Editar objetivo")}</button>
        </div>
      </div>}
      {justCreated && saved && (
        <div role="status" className="mt-4 rounded-2xl border border-emerald-300/40 bg-emerald-500/10 p-4">
          <p className="text-base font-bold text-emerald-100">🎉 Jornada criada! Agora, sua primeira vitória.</p>
          <p className="mt-1 text-sm text-emerald-50/90">A primeira missão foi pensada para caber em poucos minutos. Faça agora e veja seu progresso começar hoje.</p>
          <a href="#first-mission" className="mt-3 inline-flex min-h-11 items-center rounded-xl bg-emerald-500 px-4 text-sm font-semibold text-emerald-950 hover:bg-emerald-400">Começar minha 1ª missão ↓</a>
          {moneyDream && <QuickPiggy title={moneyDream.label} emoji={moneyDream.emoji} />}
        </div>
      )}
      {message && <p role="status" className="mt-3 text-sm">{message} {/conheça os planos|planos Pro/i.test(message) && <Link href="/planos" className="font-semibold underline">Ver planos</Link>}</p>}
      <div className="mt-5 border-t border-white/15 pt-4">
        <h4 className="font-semibold">Minhas jornadas</h4>
        {loadingJourneys ? <p className="mt-2 text-sm text-slate-300">Carregando...</p> :
          journeys.length === 0 ? <p className="mt-2 text-sm text-slate-300">Nenhuma jornada cadastrada.</p> :
          <ul className="mt-2 space-y-2">
            {journeys.map((journey) => (
              <li key={journey.id} className="rounded-lg border border-white/15 p-3 text-sm">
                <p className="font-medium">{journey.title}</p>
                <p className="mt-1 text-xs text-slate-300">Status: {journey.status === "active" ? "Em andamento" : journey.status === "paused" ? "Pausada" : journey.status === "completed" ? "Concluída" : journey.status === "archived" ? "Arquivada" : journey.status}
                  {journey.target_date ? " · Meta: " + journey.target_date.slice(0, 10).split("-").reverse().join("/") : ""}
                </p>
                <div className="mt-2 flex flex-wrap gap-2">
                  <a href={"/journey?journey=" + encodeURIComponent(journey.id)} className="inline-flex rounded-lg bg-violet-600 px-3 py-2 text-xs font-semibold text-white hover:bg-violet-500">Abrir minha jornada →</a>
                  <button type="button" disabled={journeyBusy !== null} onClick={() => {
                    setEditingJourney(journey.id);
                    setEditTitle(journey.title);
                    setEditDate(journey.target_date?.slice(0, 10) ?? "");
                  }} className="rounded-lg border border-white/30 px-3 py-2 text-xs disabled:opacity-50">Editar meta</button>
                  {(journey.status === "active" || journey.status === "paused") && (
                    <button type="button" disabled={journeyBusy !== null}
                      onClick={() => void changeJourneyStatus(journey.id, journey.status === "active" ? "paused" : "active")}
                      className="rounded-lg border border-amber-400/40 px-3 py-2 text-xs text-amber-100 disabled:opacity-50">
                      {journeyBusy === journey.id ? "Aguarde..." : journey.status === "active" ? "Pausar meta" : "Retomar meta"}
                    </button>
                  )}
                  <button type="button" disabled={journeyBusy !== null} onClick={() => void changeSavedJourney(journey.id, true)}
                    className="rounded-lg border border-rose-400/50 px-3 py-2 text-xs text-rose-200 disabled:opacity-50">
                    {journeyBusy === journey.id ? "Aguarde..." : "Excluir meta"}
                  </button>
                </div>
                {editingJourney === journey.id && (
                  <div className="mt-3 space-y-2 rounded-lg border border-violet-400/30 p-3">
                    <label className="block text-xs">Nome da meta
                      <input value={editTitle} maxLength={120} onChange={(event) => setEditTitle(event.target.value)}
                        className="mt-1 w-full rounded-lg border border-white/20 bg-slate-950 p-2 text-sm" />
                    </label>
                    <label className="block text-xs">Data-alvo (opcional)
                      <input type="date" value={editDate} onChange={(event) => setEditDate(event.target.value)}
                        className="mt-1 w-full rounded-lg border border-white/20 bg-slate-950 p-2 text-sm" />
                    </label>
                    <div className="flex flex-wrap gap-2">
                      <button type="button" disabled={journeyBusy !== null || !editTitle.trim()} onClick={() => void changeSavedJourney(journey.id, false)}
                        className="rounded-lg bg-violet-600 px-3 py-2 text-xs font-semibold disabled:opacity-50">Salvar alterações</button>
                      <button type="button" disabled={journeyBusy !== null} onClick={() => setEditingJourney(null)}
                        className="rounded-lg border border-white/30 px-3 py-2 text-xs">Cancelar</button>
                    </div>
                  </div>
                )}
                <button type="button" onClick={() => void openJourney(journey.id)}
                  className="mt-2 rounded-lg border border-white/30 px-3 py-1.5 text-xs">
                  {expandedId === journey.id ? "Fechar missões" : "Ver missões"}
                </button>
                {expandedId === journey.id && (
                  <div className="mt-3 space-y-2">
                    {missionLoading ? <p className="text-slate-300">Carregando missões...</p> :
                      <>
                        <p className="text-xs text-slate-300">
                          {missions.filter((m) => m.status === "completed").length} de {missions.length} missões concluídas
                        </p>
                        <progress aria-label="Progresso da jornada" className="w-full"
                          max={Math.max(1, missions.length)}
                          value={missions.filter((m) => m.status === "completed").length} />
                        <ul className="max-h-64 space-y-2 overflow-auto">
                          {missions.map((mission) => (
                            <li key={mission.id} className="flex items-start gap-2">
                              <input type="checkbox" className="mt-1"
                                aria-label={"Concluir missão: " + mission.title}
                                checked={mission.status === "completed"}
                                disabled={missionBusy !== null}
                                onChange={() => void toggleMission(mission.id, mission.status)} />
                              <span className={mission.status === "completed" ? "text-slate-400 line-through" : ""}>
                                {mission.title}
                              </span>
                            </li>
                          ))}
                        </ul>
                      </>
                    }
                  </div>
                )}
              </li>
            ))}
          </ul>}
      </div>
    </section>
  );
}
