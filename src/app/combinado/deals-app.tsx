"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { DEAL, brl, centsOf, closedText, ddmm, dealLink, inviteText, remindText, whatsapp, whenPt } from "@/lib/deals/rules";
import { calendarLinks } from "@/lib/deals/calendar";
import { dropDealDraft, peekDealDraft, type DealDraft } from "@/lib/deals/draft";
import { createClient } from "@/lib/supabase/client";

type Deal = {
  id: string; token: string; from: string; title: string; place: string | null; options: string[]; minPeople: number; costCents: number | null; replyBy: string; status: "open" | "closed"; chosen: number | null;
  best: { option: number; people: number } | null; hint: { kind: "cost" } | { kind: "nofit" } | { kind: "missing"; n: number } | null;
  people: { id: string; name: string; brings: string | null; included: boolean }[];
};
const field = "min-h-12 w-full rounded-xl border border-white/15 bg-white/[0.06] px-3 text-base text-white placeholder:text-slate-400 focus:border-emerald-300 focus:outline-none";
export const main = "flex min-h-12 w-full items-center justify-center rounded-xl bg-emerald-500 px-3 py-2 text-center leading-tight font-semibold text-emerald-950 disabled:opacity-50";
export const soft = "flex min-h-11 w-full items-center justify-center rounded-xl border border-emerald-300/40 px-3 text-center text-sm font-semibold text-emerald-100 disabled:opacity-50";

async function call(url: string, method: string, body?: unknown) {
  const r = await fetch(url, { method, cache: "no-store", headers: body ? { "Content-Type": "application/json" } : undefined, body: body ? JSON.stringify(body) : undefined });
  const j = await r.json().catch(() => null);
  if (r.status === 401) { window.location.assign("/login?next=%2Fcombinado"); throw new Error("login"); }
  if (!r.ok) throw new Error(j?.error ?? "Não foi possível agora. Tente de novo em instantes.");
  return j;
}

export default function DealsApp({ firstName, waiting = null }: { firstName: string; waiting?: DealDraft | null }) {
  const [deals, setDeals] = useState<Deal[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [creating, setCreating] = useState(false);
  const [fresh, setFresh] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  // Written before signing in: created once here, then the person only sends the link.
  const [initial, setInitial] = useState<DealDraft | null>(null);
  const taken = useRef(false);
  const load = useCallback(async () => {
    try { setDeals((await call("/api/deals", "GET") as { deals: Deal[] }).deals); setFailed(false); } catch (e) { if ((e as Error).message !== "login") setFailed(true); }
  }, []);
  useEffect(() => {
    queueMicrotask(() => void load());
    const again = () => { if (document.visibilityState === "visible") void load(); };
    document.addEventListener("visibilitychange", again);
    return () => document.removeEventListener("visibilitychange", again);
  }, [load]);
  const run = async (fn: () => Promise<unknown>) => {
    setBusy(true); setMsg(null);
    try { await fn(); } catch (e) { if ((e as Error).message !== "login") setMsg((e as Error).message); }
    await load(); setBusy(false);
  };
  useEffect(() => {
    if (taken.current) return;
    taken.current = true;
    const draft = peekDealDraft() ?? waiting;
    if (!draft) return;
    queueMicrotask(async () => {
      dropDealDraft();
      setBusy(true);
      // Leaves the account before creating; if it can't leave, only fills the form, so it is never created twice.
      const cleared = !waiting || !(await createClient().auth.updateUser({ data: { pending_deal: null } }).catch(() => ({ error: true }))).error;
      try {
        if (!cleared) throw new Error("Confira e toque em “Criar e convidar”.");
        const { savedAt: _savedAt, ...body } = draft;
        void _savedAt;
        const r = await call("/api/deals", "POST", body) as { token: string };
        setFresh(r.token);
      } catch (e) { if ((e as Error).message !== "login") { setMsg((e as Error).message); setInitial(draft); setCreating(true); } }
      await load(); setBusy(false);
    });
  }, [load, waiting]);
  if (!deals || (busy && !creating && !deals.length)) return <p role="status" className="rounded-2xl border border-white/10 p-4 text-sm text-slate-300">{failed ? "Os combinados não carregaram. Tente de novo em instantes." : "Carregando..."}</p>;
  const alert = msg && <p role="alert" className="rounded-xl border border-amber-300/40 p-3 text-sm text-amber-100">{msg}</p>;
  if (creating || !deals.length) return <div className="space-y-3">{alert}<NewDeal key={initial?.savedAt ?? "new"} firstName={firstName} initial={initial} busy={busy} onCancel={deals.length ? () => setCreating(false) : undefined}
    onCreate={v => run(async () => { const r = await call("/api/deals", "POST", v) as { token: string }; setFresh(r.token); setCreating(false); setInitial(null); window.scrollTo({ top: 0 }); })} /></div>;
  return (
    <div className="space-y-3">
      {alert}
      <button type="button" onClick={() => { setMsg(null); setCreating(true); }} className={main}>＋ Novo combinado</button>
      {deals.map(d => <DealCard key={d.id} deal={d} fresh={d.token === fresh} busy={busy} act={(body) => run(() => call(`/api/deals/${d.id}`, "POST", body))} />)}
    </div>
  );
}

function DealCard({ deal: d, fresh, busy, act }: { deal: Deal; fresh: boolean; busy: boolean; act: (body: Record<string, unknown>) => Promise<void> }) {
  const [confirm, setConfirm] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const link = dealLink(d.token), info = { ...d, link };
  const copy = async () => { try { await navigator.clipboard.writeText(link); setCopied(true); } catch { setCopied(false); } };
  const twice = (id: string, label: string, sure: string, body: Record<string, unknown>) => confirm === id
    ? <button type="button" disabled={busy} onClick={() => { setConfirm(null); void act(body); }} className="min-h-11 text-sm font-semibold text-rose-200 underline">{sure}</button>
    : <button type="button" onClick={() => setConfirm(id)} className="min-h-11 text-sm text-slate-400 underline">{label}</button>;
  const at = d.chosen ? d.options[d.chosen - 1] : null, going = d.people.filter(p => p.included);
  const list = (people: Deal["people"]) => <ul className="mt-2">{people.map(p => (
    <li key={p.id} className="flex items-center justify-between gap-3 border-b border-white/5 py-1 text-sm"><span className="min-w-0 break-words">{p.name}{p.brings && <span className="text-slate-400"> · leva {p.brings}</span>}</span>{twice(p.id, "Tirar", "Confirmar", { action: "remove", replyId: p.id })}</li>))}</ul>;

  if (d.status === "closed" && at) {
    const cal = calendarLinks({ title: d.title, place: d.place, at, uid: d.token }), short = going.length + 1 < d.minPeople, out = d.people.filter(p => !p.included);
    return (
      <section className="rounded-2xl border border-emerald-300/40 bg-emerald-500/[0.08] p-4">
        <p className="text-sm font-bold text-emerald-200">✅ Tá combinado</p>
        <h2 className="text-lg font-bold">{d.title}</h2>
        <p className="mt-1">{whenPt(at)}{d.place ? ` · ${d.place}` : ""}</p>
        {short && <p className="mt-3 rounded-xl border border-amber-300/40 p-3 text-sm text-amber-100">Alguém saiu: ficaram {going.length + 1} de no mínimo {d.minPeople}. Você pode manter assim ou reabrir para o grupo.</p>}
        <p className="mt-3 text-sm font-semibold">Vão {going.length + 1}: você e</p>{list(going)}
        {out.length > 0 && <p className="mt-2 text-xs text-slate-400">Não entraram desta vez: {out.map(p => p.name).join(", ")}</p>}
        <div className="mt-4 space-y-2">
          <a href={whatsapp(closedText({ ...info, at, names: [d.from, ...going.map(p => p.name)] }))} target="_blank" rel="noopener noreferrer" className={main}>Avisar o grupo no WhatsApp</a>
          <div className="grid grid-cols-2 gap-2"><a href={cal.google} target="_blank" rel="noopener noreferrer" className={soft}>Google Agenda</a><a href={cal.ics} download="combinado.ics" className={soft}>Outra agenda</a></div>
        </div>
        <div className="mt-2 flex justify-between">{twice("reopen", "Reabrir", "Confirmar: reabrir as respostas", { action: "reopen" })}{twice("cancel", "Cancelar", "Confirmar: cancelar", { action: "cancel" })}</div>
      </section>
    );
  }
  return (
    <section className="rounded-2xl border border-white/15 bg-white/[0.03] p-4">
      <h2 className="text-lg font-bold">{d.title}</h2>
      <p className="text-sm text-slate-300">{[d.place, d.costCents ? `${brl(d.costCents)} por pessoa` : null, `mínimo ${d.minPeople}`, `até ${ddmm(d.replyBy)}`].filter(Boolean).join(" · ")}</p>
      {d.best ? (
        <div className="mt-3 rounded-xl border border-emerald-300/40 bg-emerald-500/10 p-3">
          <p className="font-bold text-emerald-100">🎉 Já dá para fechar</p>
          <p className="mt-1">{whenPt(d.options[d.best.option - 1])}, com {d.best.people} pessoas</p>
          {confirm === "close"
            ? <button type="button" disabled={busy} onClick={() => { setConfirm(null); void act({ action: "close", option: d.best!.option }); }} className={main + " mt-3"}>Confirmar: fechar esta data</button>
            : <button type="button" disabled={busy} onClick={() => setConfirm("close")} className={main + " mt-3"}>Fechar esta data</button>}
        </div>
      ) : <p className="mt-3 rounded-xl bg-white/[0.05] p-3 text-sm">{
        d.hint?.kind === "cost" ? "Ainda não fecha. Um valor menor pode ajudar."
          : d.hint?.kind === "nofit" ? "Ainda não há uma data que sirva para o mínimo de pessoas. Mais respostas podem resolver, ou crie outro com novas datas."
            : `${d.hint?.n === 1 ? "Falta pelo menos 1 resposta" : `Faltam pelo menos ${d.hint?.n ?? 1} respostas`} para fechar.`}</p>}
      <div className="mt-3 space-y-2">
        <a href={whatsapp(d.people.length ? remindText(info, d.people.length) : inviteText(info))} target="_blank" rel="noopener noreferrer" className={d.best ? soft : main}>{d.people.length ? "Lembrar quem falta no WhatsApp" : fresh ? "Pronto! Enviar para o grupo no WhatsApp" : "Enviar para o grupo no WhatsApp"}</a>
        <button type="button" onClick={() => void copy()} className={soft}>{copied ? "Link copiado ✓" : "Copiar o link"}</button>
      </div>
      <p className="mt-4 text-sm font-semibold">{d.people.length ? `Responderam (${d.people.length})` : "Ninguém respondeu ainda"}</p>
      {d.people.length > 0 && <>{list(d.people)}<p className="mt-2 text-xs text-slate-400">🔒 As datas, o valor e as condições de cada um não aparecem para você.</p></>}
      <div className="mt-2 text-right">{twice("cancel", "Cancelar combinado", "Confirmar: cancelar e apagar as respostas", { action: "cancel" })}</div>
    </section>
  );
}

const weekdayOf = (d: string) => { const ms = Date.parse(`${d}T12:00:00Z`); return Number.isNaN(ms) ? "" : new Intl.DateTimeFormat("pt-BR", { weekday: "long", timeZone: "UTC" }).format(new Date(ms)); };
export type NewDealValues = Omit<DealDraft, "savedAt">;
export function NewDeal({ firstName, initial = null, busy, heading = "O que vocês vivem dizendo “vamos marcar”?", submitLabel = "Criar e convidar", confirm = 0, onCreate, onCancel }: { heading?: string; confirm?: number; firstName: string; initial?: DealDraft | null; busy: boolean; submitLabel?: string; onCreate: (v: NewDealValues) => void; onCancel?: () => void }) {
  const [title, setTitle] = useState(initial?.title ?? "");
  const [from, setFrom] = useState(initial?.from ?? firstName);
  const [place, setPlace] = useState(initial?.place ?? "");
  const [note, setNote] = useState(initial?.note ?? "");
  const [dates, setDates] = useState(initial?.options.length ? initial.options.map(o => ({ d: o.slice(0, 10), h: o.slice(11, 16) })) : [{ d: "", h: "12:00" }]);
  const [min, setMin] = useState(initial?.minPeople ?? 4);
  const [cost, setCost] = useState(initial?.costCents ? (initial.costCents / 100).toFixed(2).replace(".", ",") : "");
  const [replyBy, setReplyBy] = useState(initial?.replyBy ?? "");
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date());
  const filled = dates.filter(x => x.d && x.h), last = filled.map(x => x.d).sort().at(-1);
  const missing = title.trim().length < 3 ? "Diga o que vocês vão fazer." : !filled.length ? "Escolha ao menos uma data." : !from.trim() ? "Diga seu nome." : !replyBy ? "Escolha até quando o grupo pode responder." : last && replyBy > last ? "O prazo precisa vir antes da última data." : cost.trim() && centsOf(cost) === null ? "Confira o valor por pessoa." : null;
  // Times are always São Paulo time, whatever the phone's setting.
  const submit = () => onCreate({ title, from, place, note, minPeople: min, costCents: centsOf(cost), replyBy, options: filled.map(x => `${x.d}T${x.h}:00-03:00`) });
  // A typed "sim" in the MIKA chat is the same as the tap, and only when nothing is missing.
  const form = useRef<HTMLFormElement>(null);
  const latest = useRef(() => {});
  useEffect(() => { latest.current = () => { if (!missing && !busy) submit(); else form.current?.querySelector("[data-missing]")?.scrollIntoView({ block: "center" }); }; });
  useEffect(() => { if (confirm > 0) latest.current(); }, [confirm]);
  return (
    <form ref={form} onSubmit={e => { e.preventDefault(); if (!missing && !busy) submit(); }} className="rounded-2xl border border-emerald-300/30 bg-[#0f1a22] p-4">
      <h2 className="text-lg font-bold">{heading}</h2>
      <label className="mt-3 block text-sm">O que é<input className={field + " mt-1"} value={title} maxLength={DEAL.titleMax} placeholder="Ex.: Churrasco da turma" onChange={e => setTitle(e.target.value)} /></label>
      <fieldset className="mt-4"><legend className="text-sm">Datas que você pode <span className="text-slate-400">(até 5)</span></legend>
        <div className="mt-1 space-y-2">{dates.map((x, i) => (
          <div key={i} className="grid grid-cols-[minmax(0,1fr)_7rem_2.75rem] gap-2">
            <input type="date" aria-label={`Data ${i + 1}`} min={today} className={field} value={x.d} onChange={e => setDates(v => v.map((y, k) => k === i ? { ...y, d: e.target.value } : y))} />
            <input type="time" aria-label={`Hora ${i + 1}`} className={field} value={x.h} onChange={e => setDates(v => v.map((y, k) => k === i ? { ...y, h: e.target.value } : y))} />
            {dates.length > 1 ? <button type="button" aria-label={`Tirar data ${i + 1}`} onClick={() => setDates(v => v.filter((_, k) => k !== i))} className="min-h-12 text-slate-400">✕</button> : <span />}
            {x.d && <span className="col-span-3 -mt-1 text-xs text-emerald-200">{weekdayOf(x.d)}</span>}
          </div>))}</div>
        {dates.length < DEAL.options && <button type="button" onClick={() => setDates(v => [...v, { d: "", h: v.at(-1)?.h ?? "12:00" }])} className="mt-2 min-h-11 text-sm font-semibold text-emerald-200">＋ Outra data</button>}
      </fieldset>
      <div className="mt-3 grid grid-cols-2 gap-2">
        <label className="min-w-0 text-sm">Mínimo, com você<select className={field + " mt-1"} value={min} onChange={e => setMin(Number(e.target.value))}>{Array.from({ length: 19 }, (_, i) => i + 2).map(n => <option key={n} value={n}>{n} pessoas</option>)}</select></label>
        <label className="min-w-0 text-sm">Responder até<input type="date" min={today} max={last} className={field + " mt-1"} value={replyBy} onChange={e => setReplyBy(e.target.value)} /></label>
      </div>
      <label className="mt-3 block text-sm">Seu nome<input className={field + " mt-1"} value={from} maxLength={DEAL.nameMax} onChange={e => setFrom(e.target.value)} /></label>
      <details className="mt-3"><summary className="min-h-11 cursor-pointer py-3 text-sm text-slate-300">Lugar, valor e recado (opcional)</summary>
        <label className="block text-sm">Lugar<input className={field + " mt-1"} value={place} maxLength={DEAL.placeMax} onChange={e => setPlace(e.target.value)} /></label>
        <label className="mt-3 block text-sm">Valor por pessoa<input inputMode="decimal" className={field + " mt-1"} value={cost} maxLength={12} placeholder="R$" onChange={e => setCost(e.target.value)} /></label>
        <label className="mt-3 block text-sm">Recado para o grupo<textarea rows={2} className={field + " mt-1 py-2"} value={note} maxLength={DEAL.noteMax} onChange={e => setNote(e.target.value)} /></label>
      </details>
      <button type="submit" disabled={busy || !!missing} className={main + " mt-3"}>{busy ? "Criando..." : submitLabel}</button>
      {missing && !busy && <p data-missing className="mt-2 text-center text-xs text-slate-400">{missing}</p>}
      {onCancel && <button type="button" onClick={onCancel} className="mt-2 min-h-11 w-full text-sm text-slate-300 underline">Voltar</button>}
    </form>
  );
}
