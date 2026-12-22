"use client";

import { T, useT } from "@/components/i18n";
import { useState } from "react";
import { MAX_STEPS, MAX_SUGGESTED, MINUTE_OPTIONS, chunks, ordered, snapMinutes } from "@/lib/dreams/movement";
import { brl, parseCents } from "@/lib/money/parse-cents";

const PAGE = 5;

type Plan = { missionId: string; costCents: number; smallAction: string | null; actionMinutes: number };
type Step = { id: string; title: string; status: string; plan: Plan | null };
type State = {
  steps: Step[];
  summary: { totalCents: number; remainingCents: number; pricedSteps: number; actions: number };
  goal: { id: string; title: string; targetCents: number; savedCents: number } | null;
  weeklyCents: number | null;
  targetDate: string | null;
};
type Draft = { cost: string; action: string; minutes: number };

const centsText = (c: number) => (c > 0 ? (c / 100).toLocaleString("pt-BR", { minimumFractionDigits: c % 100 ? 2 : 0, maximumFractionDigits: 2 }) : "");

function draftsFrom(steps: Step[]): Record<string, Draft> {
  return Object.fromEntries(steps.map(s => [s.id, { cost: centsText(s.plan?.costCents ?? 0), action: s.plan?.smallAction ?? "", minutes: snapMinutes(s.plan?.actionMinutes ?? 10) }]));
}

/** Next round half hour, at least 30 minutes from now, as a value for <input type="datetime-local">. */
function defaultSlot() {
  const d = new Date(Date.now() + 30 * 60_000);
  d.setMinutes(d.getMinutes() < 30 ? 30 : 60, 0, 0);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

// "🌟 Sonho em movimento": each step gets a budget and a small action; the budget feeds the dream's savings goal.
export default function DreamMovementPanel({ journeyId }: { journeyId: string }) {
  const tx = useT();
  const [state, setState] = useState<State | null>(null);
  const [drafts, setDrafts] = useState<Record<string, Draft>>({});
  const [busy, setBusy] = useState<"load" | "suggest" | "save" | "goal" | "agenda" | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [slotFor, setSlotFor] = useState<string | null>(null);
  const [slot, setSlot] = useState(defaultSlot);
  const [open, setOpen] = useState(false);
  const [shown, setShown] = useState(PAGE);

  const url = `/api/journeys/${encodeURIComponent(journeyId)}/movement`;

  async function call(path: string, init?: RequestInit) {
    const response = await fetch(path, { cache: "no-store", ...init, headers: init?.body ? { "Content-Type": "application/json" } : undefined });
    const data = await response.json().catch(() => null);
    if (!response.ok || !data) throw new Error(data?.error ?? "Não foi possível concluir agora.");
    return data;
  }

  function apply(data: State) { setState(data); setDrafts(draftsFrom(data.steps)); }

  async function load() {
    setBusy("load"); setMessage(null);
    try { apply(await call(url) as State); }
    catch (e) { setMessage(e instanceof Error ? e.message : "Falha ao carregar."); }
    finally { setBusy(null); }
  }

  function toggle(isOpen: boolean) {
    setOpen(isOpen);
    if (isOpen && !state && busy !== "load") void load();
  }

  const list = state ? ordered(state.steps) : [];
  const visible = list.slice(0, shown);
  const isDirty = (s: Step) => {
    const d = drafts[s.id], was = draftsFrom([s])[s.id];
    return !!d && (d.cost.trim() !== was.cost || d.action.trim() !== was.action || d.minutes !== was.minutes);
  };
  const dirty = (state?.steps ?? []).filter(isDirty);

  async function suggest() {
    const missionIds = visible.filter(({ step }) => step.status !== "completed" && !drafts[step.id]?.action.trim()).map(({ step }) => step.id).slice(0, MAX_SUGGESTED);
    if (!missionIds.length) { setMessage(tx("As etapas da tela já estão preenchidas. Toque em Mostrar mais para continuar.")); return; }
    setBusy("suggest"); setMessage(null);
    try {
      const data = await call(`${url}/suggest`, { method: "POST", body: JSON.stringify({ missionIds }) }) as { suggestions: Plan[] };
      setDrafts(old => {
        const next = { ...old };
        for (const s of data.suggestions) {
          const cur = next[s.missionId] ?? { cost: "", action: "", minutes: 10 };
          next[s.missionId] = { cost: cur.cost || centsText(s.costCents), action: cur.action || (s.smallAction ?? ""), minutes: cur.action ? cur.minutes : s.actionMinutes };
        }
        return next;
      });
      setMessage(tx("A MIKA preencheu o que estava vazio. Ajuste os valores e toque em Salvar plano."));
    } catch (e) { setMessage(e instanceof Error ? e.message : "Falha."); }
    finally { setBusy(null); }
  }

  async function save() {
    if (!state) return;
    const steps = [];
    for (const s of dirty) {
      const d = drafts[s.id];
      const cost = d.cost.trim() ? parseCents(d.cost, true) : 0;
      if (cost === null) { setMessage(`${tx("Valor inválido em")} "${s.title}".`); return; }
      steps.push({ missionId: s.id, costCents: cost, smallAction: d.action.trim() || null, actionMinutes: d.minutes });
    }
    if (!steps.length) { setMessage(tx("Nada mudou desde o último salvamento.")); return; }
    setBusy("save"); setMessage(null);
    try {
      let last: State | null = null;
      // What was typed is only replaced after everything is saved.
      for (const part of chunks(steps, MAX_STEPS)) { last = await call(url, { method: "PUT", body: JSON.stringify({ steps: part }) }) as State; if (last.steps) setState(last); }
      if (last?.steps) apply(last);
      setMessage(tx("Plano salvo."));
    }
    catch (e) { setMessage(e instanceof Error ? e.message : "Falha."); }
    finally { setBusy(null); }
  }

  async function linkGoal() {
    setBusy("goal"); setMessage(null);
    try { apply(await call(url, { method: "POST", body: JSON.stringify({ action: "goal" }) }) as State); setMessage(tx("Cofrinho do sonho atualizado. Ele aparece também em Hoje.")); window.dispatchEvent(new Event("myryra:finance-updated")); }
    catch (e) { setMessage(e instanceof Error ? e.message : "Falha."); }
    finally { setBusy(null); }
  }

  async function book(missionId: string) {
    const at = new Date(slot);
    if (Number.isNaN(at.getTime())) { setMessage(tx("Escolha um dia e horário.")); return; }
    setBusy("agenda"); setMessage(null);
    try {
      await call(url, { method: "POST", body: JSON.stringify({ action: "agenda", missionId, startsAt: at.toISOString() }) });
      setSlotFor(null);
      window.dispatchEvent(new Event("myryra:events-updated"));
      window.dispatchEvent(new Event("myryra:event-saved"));
      setMessage(`${tx("Pequena ação marcada para")} ${at.toLocaleString("pt-BR", { weekday: "short", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })}.`);
    } catch (e) { setMessage(e instanceof Error ? e.message : "Falha."); }
    finally { setBusy(null); }
  }

  const saved = (s: Step) => !!s.plan?.smallAction && drafts[s.id]?.action.trim() === s.plan.smallAction;
  const goal = state?.goal;
  const pct = goal && goal.targetCents > 0 ? Math.min(100, Math.round((goal.savedCents / goal.targetCents) * 100)) : 0;

  return (
    <details open={open} onToggle={e => toggle((e.target as HTMLDetailsElement).open)} className="mt-5 rounded-2xl border border-amber-300/30 bg-gradient-to-br from-amber-400/10 to-violet-950/40 p-4">
      <summary className="cursor-pointer text-sm font-semibold text-amber-100"><T>{"🌟 Sonho em movimento"}</T></summary>
      <p className="mt-2 text-xs text-violet-200"><T>{"Quanto custa cada etapa e qual a menor ação para começar. O total vira o seu cofrinho do sonho."}</T></p>

      {busy === "load" && <p className="mt-3 text-xs text-slate-300"><T>{"Carregando..."}</T></p>}

      {state && state.steps.length === 0 && <p className="mt-3 text-xs text-slate-300"><T>{"Esta jornada ainda não tem etapas."}</T></p>}

      {state && state.steps.length > 0 && <>
        <div className="mt-3 grid grid-cols-2 gap-2 text-center">
          <div className="rounded-xl bg-white/5 px-2 py-2"><p className="text-[11px] text-violet-200"><T>{"Custo total"}</T></p><p className="text-base font-semibold text-white">{brl(state.summary.totalCents)}</p></div>
          <div className="rounded-xl bg-white/5 px-2 py-2"><p className="text-[11px] text-violet-200"><T>{"Etapas que faltam"}</T></p><p className="text-base font-semibold text-amber-200">{brl(state.summary.remainingCents)}</p></div>
        </div>

        <button type="button" disabled={!!busy} onClick={() => void suggest()} className="mt-3 w-full rounded-lg border border-amber-300/40 px-3 py-2 text-xs font-semibold text-amber-100 disabled:opacity-50">
          <T>{busy === "suggest" ? "A MIKA está pensando..." : "✨ MIKA, sugira custos e pequenas ações"}</T>
        </button>

        <ol className="mt-3 space-y-3">
          {visible.map(({ step: s, number }) => {
            const d = drafts[s.id] ?? { cost: "", action: "", minutes: 10 };
            const done = s.status === "completed";
            return (
              <li key={s.id} className={`rounded-xl border border-white/10 bg-white/5 p-3 ${done ? "opacity-60" : ""}`}>
                <p className="text-sm text-white"><span className="mr-1 text-violet-300">{number}.</span>{s.title}{done && <span className="ml-1 text-emerald-300">✓</span>}</p>
                <div className="mt-2 flex items-center gap-2">
                  <label className="flex min-w-0 flex-1 items-center gap-1 rounded-lg border border-white/15 bg-black/20 px-2">
                    <span className="text-xs text-slate-400">R$</span>
                    <input inputMode="decimal" aria-label={tx("Custo da etapa")} value={d.cost} placeholder="0" onChange={e => setDrafts(o => ({ ...o, [s.id]: { ...d, cost: e.target.value } }))} className="w-full min-w-0 bg-transparent py-1.5 text-sm text-white outline-none" />
                  </label>
                  <select aria-label={tx("Minutos")} value={d.minutes} onChange={e => setDrafts(o => ({ ...o, [s.id]: { ...d, minutes: Number(e.target.value) } }))} className="rounded-lg border border-white/15 bg-black/20 px-1 py-1.5 text-xs text-white">
                    {MINUTE_OPTIONS.map(m => <option key={m} value={m}>{m} min</option>)}
                  </select>
                </div>
                {!done && <input aria-label={tx("Pequena ação")} value={d.action} maxLength={120} placeholder={tx("⚡ Pequena ação (ex.: Pesquisar 3 preços)")} onChange={e => setDrafts(o => ({ ...o, [s.id]: { ...d, action: e.target.value } }))} className="mt-2 w-full rounded-lg border border-white/15 bg-black/20 px-2 py-1.5 text-sm text-white outline-none placeholder:text-slate-500" />}
                {!done && saved(s) && (slotFor === s.id
                  ? <div className="mt-2 flex flex-wrap items-center gap-2">
                      <input type="datetime-local" aria-label={tx("Dia e horário")} value={slot} onChange={e => setSlot(e.target.value)} className="min-w-0 flex-1 rounded-lg border border-white/15 bg-black/20 px-2 py-1.5 text-xs text-white" />
                      <button type="button" disabled={!!busy} onClick={() => void book(s.id)} className="rounded-lg bg-violet-600 px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-50"><T>{"Marcar"}</T></button>
                    </div>
                  : <button type="button" disabled={!!busy} onClick={() => { setSlot(defaultSlot()); setSlotFor(s.id); }} className="mt-2 text-xs font-semibold text-violet-200 underline"><T>{"📅 Pôr na agenda"}</T></button>)}
              </li>
            );
          })}
        </ol>
        {list.length > shown && <button type="button" onClick={() => setShown(n => n + PAGE)} className="mt-3 min-h-10 w-full rounded-lg border border-white/15 px-3 text-xs font-semibold text-violet-100">{tx("Mostrar mais ({n} etapas)", { n: list.length - shown })}</button>}

        <button type="button" disabled={!!busy} onClick={() => void save()} className="mt-3 w-full rounded-lg bg-violet-600 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50">
          <T>{busy === "save" ? "Salvando..." : "Salvar plano"}</T>
        </button>

        <div className="mt-4 rounded-xl border border-amber-300/25 bg-amber-300/5 p-3">
          <p className="text-sm font-semibold text-amber-100"><T>{"🐷 Cofrinho do sonho"}</T></p>
          {goal ? <>
            <p className="mt-1 text-xs text-slate-200">{brl(goal.savedCents)} {tx("de")} {brl(goal.targetCents)} · {pct}%</p>
            <div className="mt-2 h-2 overflow-hidden rounded-full bg-white/10"><div className="h-full bg-amber-300" style={{ width: `${pct}%` }} /></div>
            {state.weeklyCents !== null && <p className="mt-2 text-xs text-amber-200">{tx("Guardando")} {brl(state.weeklyCents)} {tx("por semana você chega até")} {new Date(`${state.targetDate}T12:00:00`).toLocaleDateString("pt-BR")}.</p>}
            {state.weeklyCents === null && !state.targetDate && <p className="mt-2 text-xs text-slate-400"><T>{"Defina um prazo na jornada para ver quanto guardar por semana."}</T></p>}
          </> : <p className="mt-1 text-xs text-slate-300"><T>{"Crie um cofrinho com o valor das etapas que faltam e acompanhe em Hoje."}</T></p>}
          <button type="button" disabled={!!busy || dirty.length > 0 || state.summary.remainingCents <= 0} onClick={() => void linkGoal()} className="mt-3 w-full rounded-lg border border-amber-300/50 px-3 py-2 text-xs font-semibold text-amber-100 disabled:opacity-50">
            <T>{goal ? "Atualizar meta do cofrinho" : "Criar cofrinho do sonho"}</T>
          </button>
          {dirty.length > 0 && <p className="mt-2 text-xs text-slate-300"><T>{"Salve o plano antes de atualizar o cofrinho."}</T></p>}
        </div>
      </>}

      {message && <p role="status" className="mt-3 text-xs text-violet-100">{message}</p>}
      <p className="mt-3 text-[11px] text-slate-400"><T>{"Os valores são estimativas para planejar, não orçamento nem orientação financeira."}</T></p>
    </details>
  );
}
