"use client";

import { T, useLocale, useT } from "@/components/i18n";
import Link from "next/link";
import { useEffect, useState } from "react";
import UniverseNav from "@/components/universe-nav";
import PlanetHeader, { PAGE_WIDTH } from "@/components/planet-header";
import PushToggle from "@/components/push-toggle";
import RoutineTestButton from "@/components/routine-test-button";
import { MAX_CUSTOM_ROUTINES, SMART_EXAMPLES, ROUTINE_HOURS, ROUTINE_TEMPLATES, WEEKDAYS, scheduleLabel, type RoutineTemplate } from "@/lib/routines/templates";

type Routine = { id: string; template: string; enabled: boolean; hour: number; weekday: number | null; title?: string | null; message?: string | null; mode?: "lembrete" | "inteligente" };
type Run = { routine_id: string; run_date: string; summary: string; detail?: string | null; created_at: string };

const HOURS = Array.from({ length: ROUTINE_HOURS.max - ROUTINE_HOURS.min + 1 }, (_, i) => ROUTINE_HOURS.min + i);
const select = "h-10 rounded-lg border border-white/15 bg-slate-950 px-2 text-sm text-white";

/** Rotinas da MIKA: ready automations the person turns on, with their own time and day. */
export default function RoutinesPage() {
  const tr = useT();
  const locale = useLocale();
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
    if (patch.enabled) setMessage({ text: tr("Pronto! {what}: {when}.", { what: `${t.emoji} ${tr(t.title)}`, when: scheduleLabel(saved, locale) }) });
  }

  const [form, setForm] = useState<{ title: string; message: string; hour: number; weekday: string; mode: "lembrete" | "inteligente" }>({ title: "", message: "", hour: 8, weekday: "", mode: "inteligente" });
  async function saveCustom(r: Partial<Routine> & { id?: string }, patch: Record<string, unknown>) {
    const key = r.id ?? "new";
    setBusy(key); setMessage(null);
    const body = { template: "personalizada", id: r.id, title: r.title, message: r.message, mode: r.mode, hour: r.hour, weekday: r.weekday ?? null, enabled: r.enabled ?? true, ...patch };
    const res = await fetch("/api/mika/routines", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }).catch(() => null);
    const j = res ? await res.json().catch(() => ({})) : {};
    setBusy(null);
    if (!res?.ok) { setMessage({ text: (j as { error?: string }).error ?? "Não foi possível salvar agora.", upgrade: (j as { code?: string }).code === "PLAN_LIMIT_ROUTINES" }); return false; }
    const saved = (j as { routine: Routine }).routine;
    setRoutines(list => [...(list ?? []).filter(x => x.id !== saved.id), saved]);
    if (!r.id) setMessage({ text: tr("Pronto! {what}: {when}.", { what: `🤖 ${saved.title}`, when: scheduleLabel(saved, locale) }) });
    return true;
  }
  async function removeCustom(r: Routine) {
    setBusy(r.id);
    const res = await fetch("/api/mika/routines", { method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: r.id }) }).catch(() => null);
    setBusy(null);
    if (res?.ok) setRoutines(list => (list ?? []).filter(x => x.id !== r.id)); else setMessage({ text: "Não foi possível apagar agora." });
  }
  async function createCustom() {
    const ok = await saveCustom({}, { title: form.title, message: form.message, mode: form.mode, hour: form.hour, weekday: form.weekday === "" ? null : Number(form.weekday) });
    if (ok) setForm(f => ({ ...f, title: "", message: "" }));
  }
  const customs = (routines ?? []).filter(r => r.template === "personalizada");

  const on = (routines ?? []).filter(r => r.enabled).length;
  const titleOf = (id: string) => { const r = routines?.find(x => x.id === id); if (r?.template === "personalizada") return `${r.mode === "inteligente" ? "✨" : "🤖"} ${r.title}`; const t = ROUTINE_TEMPLATES.find(x => x.id === r?.template); return t ? `${t.emoji} ${tr(t.title)}` : tr("Rotina"); };

  return (
    <main className="min-h-dvh bg-[#070b1a] px-3 pb-[calc(11rem+env(safe-area-inset-bottom))] pt-5 text-white sm:px-6 lg:pt-0 lg:pb-8">
      <UniverseNav active="voce" />
      <div className={`${PAGE_WIDTH} space-y-5`}>
        <Link href="/hoje" className="text-sm text-violet-300"><T>{"← Voltar"}</T></Link>
        <PlanetHeader planet="voce" mascot title="Rotinas da MIKA" subtitle="Ligue o que você quer que a MIKA faça por você, no horário que preferir. Desligue quando quiser." />
        {routines === null && <p className="text-sm text-slate-400"><T>{"Carregando..."}</T></p>}
        {routines !== null && (
          <>
            <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-white/10 bg-white/[0.04] p-3 text-sm">
              <span>{on} rotina{on === 1 ? "" : "s"} ligada{on === 1 ? "" : "s"}{limit !== null ? ` de ${limit} do seu plano` : ""}</span>
              <span className="text-slate-400"><T>{"· Para receber os avisos, deixe as notificações ligadas:"}</T></span>
              <PushToggle compact />
            </div>
            {message && <p role="status" className="rounded-xl border border-violet-300/30 bg-violet-500/10 p-3 text-sm">{tr(message.text)}{message.upgrade && <> <Link href="/planos" className="underline"><T>{"Ver planos"}</T></Link></>}</p>}
            <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {ROUTINE_TEMPLATES.map(t => {
                const r = routines.find(x => x.template === t.id);
                const enabled = !!r?.enabled;
                const hour = r?.hour ?? t.hour, weekday = r ? r.weekday : t.weekday;
                return (
                  <li key={t.id} className={`flex flex-col rounded-2xl border p-4 ${enabled ? "border-violet-400/60 bg-violet-500/10" : "border-white/10 bg-white/[0.03]"}`}>
                    <p className="text-2xl" aria-hidden="true">{t.emoji}</p>
                    <h2 className="mt-1 font-bold">{tr(t.title)}</h2>
                    <p className="mt-1 flex-1 text-xs text-slate-300">{tr(t.description)}</p>
                    <div className="mt-3 flex flex-wrap gap-2">
                      {t.weekday !== null && (
                        <select aria-label={tr("Dia da rotina {name}", { name: tr(t.title) })} value={weekday ?? 0} disabled={busy === t.id} onChange={e => void save(t, { weekday: Number(e.target.value), enabled })} className={select}>
                          {WEEKDAYS.map((d, i) => <option key={d} value={i}>{tr(d)}</option>)}
                        </select>
                      )}
                      <select aria-label={tr("Horário da rotina {name}", { name: tr(t.title) })} value={hour} disabled={busy === t.id} onChange={e => void save(t, { hour: Number(e.target.value), enabled })} className={select}>
                        {HOURS.map(h => <option key={h} value={h}>{h}h</option>)}
                      </select>
                    </div>
                    {enabled && r && <RoutineTestButton id={r.id} className="mt-2" />}
                    <button type="button" disabled={busy === t.id} aria-pressed={enabled} onClick={() => void save(t, { enabled: !enabled })}
                      className={`mt-3 min-h-11 rounded-xl text-sm font-semibold disabled:opacity-50 ${enabled ? "border border-white/20 text-slate-200 hover:bg-white/5" : "bg-violet-600 hover:bg-violet-500"}`}>
                      {busy === t.id ? tr("Salvando...") : enabled ? tr("✓ Ligada · desligar") : tr("Ligar")}
                    </button>
                  </li>
                );
              })}
            </ul>
            <section aria-labelledby="custom-title" className="rounded-2xl border border-white/10 bg-white/[0.03] p-4">
              <h2 id="custom-title" className="font-bold"><T>{"🤖 Suas rotinas"}</T></h2>
              <p className="mt-1 text-xs text-slate-300"><T>{"Dois tipos:"}</T> <b className="text-white"><T>{"✨ Inteligente"}</T></b><T>{", a MIKA faz um trabalho com os seus dados (resume, analisa, sugere) e te manda o resultado;"}</T> <b className="text-white"><T>{"🤖 Lembrete"}</T></b><T>{", ela manda a sua mensagem. Sempre no dia e horário que você escolher, como notificação no celular. Também dá para pedir à MIKA em Pedidos e suporte."}</T></p>
              {customs.length > 0 && (
                <ul className="mt-3 space-y-2">
                  {customs.map(r => (
                    <li key={r.id} className={`flex flex-wrap items-center gap-2 rounded-xl border p-3 text-sm ${r.enabled ? "border-violet-400/50 bg-violet-500/10" : "border-white/10"}`}>
                      <div className="min-w-0 flex-1 basis-60"><p className="font-semibold">{r.mode === "inteligente" ? "✨" : "🤖"} {r.title} <span className="ml-1 rounded-full bg-white/10 px-2 py-0.5 text-[10px] font-normal text-slate-300"><T>{r.mode === "inteligente" ? "Inteligente" : "Lembrete"}</T></span></p>
                        <p className="text-xs text-slate-300">{!r.enabled && tr("Desligada.") + " "}{r.mode === "inteligente" ? tr("{when}, a MIKA faz isto e te manda o resultado no celular:", { when: scheduleLabel(r, locale) }) : tr("{when} você recebe no celular:", { when: scheduleLabel(r, locale) })}</p>
                        <p className="mt-1 rounded-lg bg-slate-950/70 px-2 py-1 text-xs text-slate-100">{r.message}</p></div>
                      <RoutineTestButton id={r.id} smart={r.mode === "inteligente"} />
                      <button type="button" disabled={busy === r.id} aria-pressed={r.enabled} onClick={() => void saveCustom(r, { enabled: !r.enabled })} className="min-h-10 rounded-lg border border-white/20 px-3 text-xs disabled:opacity-50"><T>{r.enabled ? "✓ Ligada · desligar" : "Ligar"}</T></button>
                      <button type="button" disabled={busy === r.id} onClick={() => void removeCustom(r)} aria-label={tr("Apagar a rotina {name}", { name: r.title ?? "" })} className="min-h-10 rounded-lg px-3 text-xs text-rose-200 hover:bg-rose-500/10 disabled:opacity-50"><T>{"Apagar"}</T></button>
                    </li>
                  ))}
                </ul>
              )}
              {customs.length < MAX_CUSTOM_ROUTINES && (
                <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <div role="radiogroup" aria-label={tr("Tipo de rotina")} className="flex gap-2 sm:col-span-2">
                    {([["inteligente", "✨ Inteligente", "a MIKA pensa e te manda o resultado"], ["lembrete", "🤖 Lembrete", "a MIKA manda a sua mensagem"]] as const).map(([m, label, hint]) => (
                      <button key={m} type="button" role="radio" aria-checked={form.mode === m} onClick={() => setForm(f => ({ ...f, mode: m }))} className={`min-h-11 flex-1 rounded-xl border px-3 text-left text-sm ${form.mode === m ? "border-violet-400 bg-violet-500/15" : "border-white/15 hover:bg-white/5"}`}><b>{label}</b><span className="block text-[11px] text-slate-300">{hint}</span></button>
                    ))}
                  </div>
                  {form.mode === "inteligente" && <div className="flex flex-wrap gap-2 sm:col-span-2">{SMART_EXAMPLES.map(x => <button key={x.title} type="button" onClick={() => setForm(f => ({ ...f, title: tr(x.title), message: tr(x.message), hour: x.hour, weekday: x.weekday === null ? "" : String(x.weekday) }))} className="rounded-full border border-violet-400/40 px-3 py-1 text-xs text-violet-100 hover:bg-violet-600/20">{tr(x.title)}</button>)}</div>}
                  <label className="text-xs text-slate-300"><T>{"Nome"}</T><input value={form.title} maxLength={60} onChange={e => setForm(f => ({ ...f, title: e.target.value }))} placeholder={tr("Ex.: Academia")} className="mt-1 h-10 w-full rounded-lg border border-white/15 bg-white/[0.05] px-3 text-sm text-white" /></label>
                  <label className="text-xs text-slate-300"><T>{form.mode === "inteligente" ? "O que a MIKA deve fazer" : "Mensagem da MIKA"}</T><input value={form.message} maxLength={form.mode === "inteligente" ? 400 : 200} onChange={e => setForm(f => ({ ...f, message: e.target.value }))} placeholder={form.mode === "inteligente" ? "Ex.: Veja quanto falta no cofrinho e sugira quanto guardar" : "Ex.: Bora treinar? 30 minutos já contam."} className="mt-1 h-10 w-full rounded-lg border border-white/15 bg-white/[0.05] px-3 text-sm text-white" /></label>
                  <label className="text-xs text-slate-300"><T>{"Quando"}</T><select value={form.weekday} onChange={e => setForm(f => ({ ...f, weekday: e.target.value }))} className={`${select} mt-1 w-full`}><option value=""><T>{"Todo dia"}</T></option>{WEEKDAYS.map((d, i) => <option key={d} value={i}>{locale === "en" ? `Every ${tr(d)}` : `${i === 0 || i === 6 ? "Todo" : "Toda"} ${d}`}</option>)}</select></label>
                  <label className="text-xs text-slate-300"><T>{"Horário"}</T><select value={form.hour} onChange={e => setForm(f => ({ ...f, hour: Number(e.target.value) }))} className={`${select} mt-1 w-full`}>{HOURS.map(h => <option key={h} value={h}>{h}h</option>)}</select></label>
                  <button type="button" disabled={busy === "new"} onClick={() => void createCustom()} className="min-h-11 rounded-xl bg-violet-600 text-sm font-semibold hover:bg-violet-500 disabled:opacity-50 sm:col-span-2"><T>{busy === "new" ? "Criando..." : "Criar e ligar rotina"}</T></button>
                </div>
              )}
            </section>
            <section aria-labelledby="runs-title" className="rounded-2xl border border-white/10 bg-white/[0.03] p-4">
              <h2 id="runs-title" className="font-bold"><T>{"✦ O que a MIKA fez por você"}</T></h2>
              {runs.length === 0 ? <p className="mt-1 text-sm text-slate-400"><T>{"Assim que uma rotina rodar, ela aparece aqui."}</T></p> : (
                <ul className="mt-2 space-y-2 text-sm">
                  {runs.map(x => (
                    <li key={x.routine_id + x.run_date} className="flex gap-3">
                      <span className="shrink-0 text-xs text-slate-400">{new Date(x.created_at).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit", timeZone: "America/Sao_Paulo" })}</span>
                      <span className="min-w-0"><b>{titleOf(x.routine_id)}</b> · {x.summary}
                        {x.detail && x.detail !== x.summary && <details className="mt-1"><summary className="cursor-pointer text-xs text-violet-200"><T>{"Ver resultado completo"}</T></summary><p className="mt-1 whitespace-pre-line text-xs text-slate-300">{x.detail}</p></details>}</span>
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
