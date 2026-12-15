"use client";

import { T, useT } from "@/components/i18n";
import { useState } from "react";
import { saveCloudPlan } from "@/lib/plan-cloud";
import type { Decision } from "@/lib/decide/decision";

/** "Decidir com a MIKA": the person decides; the MIKA organizes pros, cons, questions and a small next step. */
export default function DecideCard() {
  const tx = useT();
  const [question, setQuestion] = useState("");
  const [options, setOptions] = useState<string[]>(["", ""]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [decision, setDecision] = useState<Decision | null>(null);
  const [crisis, setCrisis] = useState("");
  const [saved, setSaved] = useState(false);

  async function think() {
    setBusy(true); setError(""); setDecision(null); setCrisis(""); setSaved(false);
    try {
      const res = await fetch("/api/mika/decide", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ question, options: options.filter(o => o.trim()) }) });
      const out = await res.json().catch(() => null);
      if (out?.safety) { setCrisis(String(out.reply ?? "")); return; }
      if (!res.ok || !out?.decision) throw new Error(out?.error ?? "Não foi possível agora.");
      setDecision(out.decision as Decision);
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Não foi possível agora."); }
    finally { setBusy(false); }
  }

  async function addTask() {
    if (!decision) return;
    try {
      await saveCloudPlan("Decisões", [{ id: crypto.randomUUID(), title: `Decisão: ${decision.next_step}`.slice(0, 200), priority: "Média", dueDate: null, completed: false }]);
      setSaved(true);
    } catch { setError("Não foi possível salvar a tarefa."); }
  }

  const field = "w-full rounded-xl border border-white/15 bg-white/[0.05] p-3 text-sm text-white placeholder:text-slate-500";
  return (
    <section aria-labelledby="decide-title" className="mt-5 scroll-mt-24 rounded-2xl border border-violet-400/25 bg-[#120f2a] p-4">
      <h2 id="decide-title" className="font-bold"><T>{"🤔 Decidir com a MIKA"}</T></h2>
      <p className="mt-1 text-xs text-slate-400"><T>{"Você decide. A MIKA organiza prós e contras, faz as perguntas certas e sugere um passo pequeno."}</T></p>
      <textarea value={question} onChange={e => setQuestion(e.target.value)} maxLength={600} rows={3} placeholder={tx("Ex.: aceito a proposta de emprego em outra cidade ou fico onde estou?")} aria-label={tx("Qual decisão você precisa tomar?")} className={`${field} mt-3`} />
      <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
        {options.map((o, i) => (
          <input key={i} value={o} onChange={e => setOptions(list => list.map((x, j) => j === i ? e.target.value : x))} maxLength={80} placeholder={`Opção ${String.fromCharCode(65 + i)} (opcional)`} aria-label={`Opção ${i + 1}`} className={field} />
        ))}
      </div>
      {options.length < 4 && <button type="button" onClick={() => setOptions(l => [...l, ""])} className="mt-2 text-xs text-violet-300 underline"><T>{"+ outra opção"}</T></button>}
      <button type="button" disabled={busy || question.trim().length < 8} onClick={() => void think()} className="mt-3 h-11 w-full rounded-xl bg-violet-600 text-sm font-semibold hover:bg-violet-500 disabled:opacity-50"><T>{busy ? "Pensando com você..." : "Pensar comigo"}</T></button>
      {error && <p role="alert" className="mt-2 text-xs text-rose-200"><T>{error}</T></p>}

      {crisis && (
        <div role="alert" className="mt-3 space-y-2 rounded-xl border border-amber-300/40 bg-amber-500/10 p-3 text-sm">
          <p className="whitespace-pre-line">{crisis}</p>
          <div className="flex flex-wrap gap-2">
            <a href="tel:188" className="rounded-lg bg-amber-500 px-3 py-2 font-semibold text-black"><T>{"Ligar CVV 188"}</T></a>
            <a href="https://cvv.org.br" target="_blank" rel="noopener noreferrer" className="rounded-lg border border-amber-300/50 px-3 py-2"><T>{"Chat do CVV"}</T></a>
            <a href="tel:192" className="rounded-lg border border-rose-300/50 px-3 py-2 text-rose-100"><T>{"SAMU 192"}</T></a>
          </div>
        </div>
      )}

      {decision && (
        <div className="mt-4 space-y-3">
          <p className="text-sm text-violet-50">{decision.summary}</p>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {decision.options.map(o => (
              <div key={o.name} className="rounded-xl border border-white/10 bg-white/[0.04] p-3 text-sm">
                <p className="font-semibold">{o.name}</p>
                {o.pros.length > 0 && <ul className="mt-1 space-y-0.5 text-emerald-100">{o.pros.map(p => <li key={p}>＋ {p}</li>)}</ul>}
                {o.cons.length > 0 && <ul className="mt-1 space-y-0.5 text-rose-100">{o.cons.map(c => <li key={c}>－ {c}</li>)}</ul>}
              </div>
            ))}
          </div>
          {decision.questions.length > 0 && (
            <div className="rounded-xl bg-white/[0.04] p-3 text-sm"><p className="font-semibold"><T>{"Pergunte a você:"}</T></p><ul className="mt-1 list-disc space-y-0.5 pl-5 text-slate-200">{decision.questions.map(q => <li key={q}>{q}</li>)}</ul></div>
          )}
          <div className="rounded-xl border border-fuchsia-300/30 bg-fuchsia-500/10 p-3 text-sm">
            <p><span className="font-semibold"><T>{"Próximo passo:"}</T></span> {decision.next_step}</p>
            {saved ? <p className="mt-2 text-xs text-emerald-200"><T>{"✓ Adicionado às suas tarefas."}</T></p>
              : <button type="button" onClick={() => void addTask()} className="mt-2 rounded-lg bg-fuchsia-600 px-3 py-1.5 text-xs font-semibold"><T>{"Adicionar às tarefas"}</T></button>}
          </div>
          {decision.caution && <p className="text-xs text-amber-200">⚠️ {decision.caution}</p>}
          <p className="text-[11px] text-slate-500">A MIKA ajuda a pensar; a decisão é sua. Não é aconselhamento financeiro, jurídico ou médico.</p>
        </div>
      )}
    </section>
  );
}
