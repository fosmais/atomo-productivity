"use client";

import Link from "next/link";
import UniverseNav from "@/components/universe-nav";
import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import type { ConcursoEdital, ConcursoSubject } from "@/lib/concurso/edital";

type Plan = { draft: { title: string; weeks: number; targetDate: string; missions: { id: string; title: string; week: number }[] }; allocation: { subject: string; weeks: number }[]; snapshotId: string };

const input = "h-11 w-full rounded-xl border border-white/15 bg-white/[0.04] px-3 text-base text-white outline-none focus:border-violet-400 focus:ring-4 focus:ring-violet-500/20";

export default function ConcursoWizard() {
  const router = useRouter();
  const [step, setStep] = useState<"source" | "review" | "plan">("source");
  const [file, setFile] = useState<File | null>(null);
  const [text, setText] = useState("");
  const [edital, setEdital] = useState<ConcursoEdital | null>(null);
  const [plan, setPlan] = useState<Plan | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const keyRef = useRef<string | null>(null);

  async function analyze() {
    setBusy("Lendo o edital com a MIKA... isso leva até 1 minuto."); setError(null);
    try {
      const form = new FormData();
      if (file) form.append("file", file); else form.append("text", text);
      const response = await fetch("/api/journeys/concurso/analyze", { method: "POST", body: form, cache: "no-store" });
      const data = await response.json().catch(() => null);
      if (response.status === 401) { router.push("/login?next=%2Fjourney"); return; }
      if (!response.ok || !data?.edital) throw new Error(data?.error ?? "Não foi possível ler o edital.");
      setEdital(data.edital as ConcursoEdital); setStep("review");
    } catch (e) { setError(e instanceof Error ? e.message : "Não foi possível ler o edital."); }
    finally { setBusy(null); }
  }

  async function buildPlan() {
    if (!edital) return;
    setBusy("Montando seu plano de estudo..."); setError(null);
    try {
      const response = await fetch("/api/journeys/concurso/plan", { method: "POST", headers: { "Content-Type": "application/json" }, cache: "no-store", body: JSON.stringify(edital) });
      const data = await response.json().catch(() => null);
      if (!response.ok || !data?.snapshotId) throw new Error(data?.error ?? "Não foi possível montar o plano.");
      setPlan(data as Plan); keyRef.current = null; setStep("plan");
    } catch (e) { setError(e instanceof Error ? e.message : "Não foi possível montar o plano."); }
    finally { setBusy(null); }
  }

  async function confirm() {
    if (!plan) return;
    if (!keyRef.current) keyRef.current = crypto.randomUUID();
    setBusy("Criando sua jornada..."); setError(null);
    try {
      const response = await fetch("/api/journeys/confirm", { method: "POST", headers: { "Content-Type": "application/json" }, cache: "no-store",
        body: JSON.stringify({ confirmed: true, confirmationKey: keyRef.current, snapshotId: plan.snapshotId }) });
      const data = await response.json().catch(() => null);
      if (!response.ok) throw new Error(data?.error ?? "Não foi possível criar a jornada.");
      const id = data?.journey?.id;
      router.push(typeof id === "string" ? `/journey?journey=${encodeURIComponent(id)}` : "/journey");
    } catch (e) { setError(e instanceof Error ? e.message : "Não foi possível criar a jornada."); setBusy(null); }
  }

  const updateSubject = (i: number, patch: Partial<ConcursoSubject>) =>
    setEdital(ed => ed ? { ...ed, subjects: ed.subjects.map((s, j) => (j === i ? { ...s, ...patch } : s)) } : ed);

  return (
    <main className="min-h-dvh bg-[#08061a] px-5 pb-[calc(11rem+env(safe-area-inset-bottom))] pt-6 text-white lg:pt-0 lg:pb-8">
      <UniverseNav active="ensina" />
      <div className="mx-auto max-w-2xl">
        <nav className="flex items-center justify-between">
          <Link href="/mika-professora" className="text-sm text-violet-300 hover:text-white">← Ensina</Link>
          <span className="text-xs font-bold uppercase tracking-[.2em] text-violet-300">Modo Concurso</span>
        </nav>
        <ol className="mt-6 flex gap-2 text-xs" aria-label="Etapas">
          {[["source", "1. Edital"], ["review", "2. Revisar"], ["plan", "3. Plano"]].map(([id, label]) => (
            <li key={id} className={`flex-1 rounded-full px-3 py-1.5 text-center ${step === id ? "bg-violet-600 font-semibold" : "bg-white/[0.06] text-slate-400"}`}>{label}</li>
          ))}
        </ol>

        {step === "source" && (
          <section className="mt-6">
            <h1 className="text-2xl font-bold">Transforme o edital em plano de estudo</h1>
            <p className="mt-2 text-sm text-slate-300">A MIKA lê o edital, separa as matérias pelo peso e distribui as semanas até a prova, com simulados no final. Você revisa tudo antes de criar.</p>
            <label className="mt-6 flex cursor-pointer flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-violet-400/40 bg-violet-500/5 p-6 text-center hover:bg-violet-500/10">
              <span className="text-3xl" aria-hidden="true">📄</span>
              <span className="font-semibold">{file ? file.name : "Enviar o PDF do edital"}</span>
              <span className="text-xs text-slate-400">Até 8 MB</span>
              <input type="file" accept="application/pdf" className="sr-only" onChange={e => { setFile(e.target.files?.[0] ?? null); setText(""); }} />
            </label>
            <div className="my-4 flex items-center gap-3 text-xs uppercase tracking-wider text-slate-500"><span className="h-px flex-1 bg-white/10" />ou cole o texto<span className="h-px flex-1 bg-white/10" /></div>
            <textarea value={text} onChange={e => { setText(e.target.value); setFile(null); }} rows={6} placeholder="Cole aqui o conteúdo programático do seu cargo..." className="w-full rounded-xl border border-white/15 bg-white/[0.04] p-3 text-base text-white outline-none focus:border-violet-400" />
            <button type="button" disabled={!!busy || (!file && text.trim().length < 200)} onClick={() => void analyze()} className="mt-4 h-12 w-full rounded-xl bg-gradient-to-r from-violet-600 to-fuchsia-600 font-semibold disabled:opacity-50">{busy ?? "Ler edital com a MIKA"}</button>
            <p className="mt-3 text-xs text-slate-500">O arquivo é usado só para esta leitura e não fica salvo.</p>
          </section>
        )}

        {step === "review" && edital && (
          <section className="mt-6 space-y-4">
            <h1 className="text-2xl font-bold">Confira o que a MIKA entendeu</h1>
            <p className="text-sm text-slate-300">Ajuste o que precisar. O peso decide quantas semanas cada matéria recebe.</p>
            <label className="block text-sm">Concurso<input className={input + " mt-1"} value={edital.contest} maxLength={90} onChange={e => setEdital({ ...edital, contest: e.target.value })} /></label>
            <label className="block text-sm">Data da prova<input type="date" className={input + " mt-1"} value={edital.examDate ?? ""} onChange={e => setEdital({ ...edital, examDate: e.target.value || null })} /></label>
            {!edital.examDate && <p className="text-xs text-amber-200">O edital não trazia a data da prova. Informe a data prevista.</p>}
            <ul className="space-y-2">
              {edital.subjects.map((s, i) => (
                <li key={i} className="rounded-xl border border-white/10 bg-white/[0.04] p-3">
                  <div className="flex items-center gap-2">
                    <input className="h-9 min-w-0 flex-1 rounded-lg bg-transparent px-2 font-semibold outline-none focus:bg-white/5" value={s.name} maxLength={60} onChange={e => updateSubject(i, { name: e.target.value })} aria-label="Matéria" />
                    <label className="flex items-center gap-1 text-xs text-slate-300">Peso
                      <select value={s.weight} onChange={e => updateSubject(i, { weight: Number(e.target.value) })} className="h-9 rounded-lg bg-white/10 px-2 text-white">
                        {Array.from({ length: 10 }, (_, k) => k + 1).map(n => <option key={n} value={n}>{n}</option>)}
                      </select>
                    </label>
                    <button type="button" aria-label={`Remover ${s.name}`} onClick={() => setEdital({ ...edital, subjects: edital.subjects.filter((_, j) => j !== i) })} className="h-9 rounded-lg px-2 text-slate-400 hover:bg-white/10 hover:text-white">✕</button>
                  </div>
                  {s.topics.length > 0 && <p className="mt-1 px-2 text-xs text-slate-400">{s.topics.slice(0, 5).join(" · ")}{s.topics.length > 5 ? ` · +${s.topics.length - 5}` : ""}</p>}
                </li>
              ))}
            </ul>
            <button type="button" onClick={() => setEdital({ ...edital, subjects: [...edital.subjects, { name: "Nova matéria", weight: 1, topics: [] }].slice(0, 20) })} className="text-sm font-semibold text-violet-300">＋ Adicionar matéria</button>
            <div className="flex gap-3">
              <button type="button" onClick={() => setStep("source")} className="h-12 flex-1 rounded-xl border border-white/20 font-semibold">Voltar</button>
              <button type="button" disabled={!!busy || !edital.examDate || edital.subjects.length === 0} onClick={() => void buildPlan()} className="h-12 flex-[2] rounded-xl bg-violet-600 font-semibold disabled:opacity-50">{busy ?? "Montar meu plano"}</button>
            </div>
          </section>
        )}

        {step === "plan" && plan && (
          <section className="mt-6 space-y-4">
            <h1 className="text-2xl font-bold">{plan.draft.title}</h1>
            <p className="text-sm text-slate-300">{plan.draft.weeks} semanas até a prova · 2 missões por semana · simulados no final.</p>
            <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {plan.allocation.map(a => (
                <li key={a.subject} className="flex items-center justify-between rounded-xl bg-white/[0.05] px-3 py-2 text-sm"><span className="truncate">{a.subject}</span><strong className="text-orange-200">{a.weeks} sem.</strong></li>
              ))}
            </ul>
            <details className="rounded-xl border border-white/10 p-3">
              <summary className="cursor-pointer text-sm font-semibold">Ver as primeiras semanas</summary>
              <ul className="mt-2 space-y-1 text-sm text-slate-300">{plan.draft.missions.slice(0, 8).map(m => <li key={m.id}>{m.title}</li>)}</ul>
            </details>
            <p className="text-xs text-slate-400">A prévia vale por 15 minutos. Depois de criar, use “Meta → Agenda” na Jornada para encaixar os estudos nos seus horários livres.</p>
            <div className="flex gap-3">
              <button type="button" onClick={() => setStep("review")} className="h-12 flex-1 rounded-xl border border-white/20 font-semibold">Ajustar</button>
              <button type="button" disabled={!!busy} onClick={() => void confirm()} className="h-12 flex-[2] rounded-xl bg-gradient-to-r from-violet-600 to-fuchsia-600 font-semibold disabled:opacity-50">{busy ?? "Criar minha jornada"}</button>
            </div>
          </section>
        )}

        {error && <p role="alert" className="mt-4 rounded-xl border border-rose-400/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-200">{error} {/conheça os planos|planos Pro/i.test(error) && <Link href="/planos" className="font-semibold underline">Ver planos</Link>}</p>}
      </div>
    </main>
  );
}
