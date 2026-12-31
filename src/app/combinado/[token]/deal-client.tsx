"use client";

import Link from "next/link";
import { use, useCallback, useEffect, useState } from "react";
import { brl, ddmm, whenPt } from "@/lib/deals/rules";
import { countDealStep } from "@/lib/deals/count";
import { calendarLinks } from "@/lib/deals/calendar";

type View = {
  from: string; title: string; place: string | null; note: string | null; options: string[]; minPeople: number; costCents: number | null; replyBy: string; status: "open" | "closed"; answered: number;
  chosen: number | null; going: { name: string; brings: string | null }[] | null;
  me: { name: string; choices: number[]; costOk: boolean; minPeople: number | null; brings: string | null; included: boolean } | null;
};
const field = "min-h-12 w-full rounded-xl border border-white/15 bg-white/[0.06] px-3 text-base text-white placeholder:text-slate-400 focus:border-emerald-300 focus:outline-none";
const box = "mx-auto max-w-lg rounded-3xl border border-emerald-300/30 bg-[#0f1a22] p-5";

/** What the group sees from the WhatsApp link. No account; the answer's key stays on this device. */
export default function DealClient({ params }: { params: Promise<{ token: string }> }) {
  const { token } = use(params);
  const [view, setView] = useState<View | null>(null);
  const [state, setState] = useState<"loading" | "missing" | "offline" | "ready">("loading");
  const [replyKey, setReplyKey] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState("");
  const [choices, setChoices] = useState<number[]>([]);
  const [costOk, setCostOk] = useState<boolean | null>(null);
  const [min, setMin] = useState("");
  const [brings, setBrings] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [confirmLeave, setConfirmLeave] = useState(false);
  const store = `myryra_deal_${token}`;

  const load = useCallback(async (k: string | null) => {
    const r = await fetch(`/api/combinado/${encodeURIComponent(token)}`, { cache: "no-store", headers: k ? { "x-reply-key": k } : {} }).catch(() => null);
    if (!r) { setState(s => s === "ready" ? s : "offline"); return; }
    if (r.status === 404) { setState("missing"); return; }
    const v = r.ok ? await r.json().catch(() => null) as View | null : null;
    if (!v) { setState(s => s === "ready" ? s : "offline"); return; }
    setView(v); setState("ready"); setReplyKey(v.me ? k : null);
    if (!k && v.status === "open") countDealStep("guest_open");
    if (v.me) { setName(v.me.name); setChoices(v.me.choices); setCostOk(v.me.costOk); setMin(v.me.minPeople ? String(v.me.minPeople) : ""); setBrings(v.me.brings ?? ""); }
  }, [token]);
  useEffect(() => {
    let k: string | null = null;
    try { k = localStorage.getItem(store); } catch { /* storage unavailable */ }
    queueMicrotask(() => void load(k));
  }, [load, store]);

  async function send(picked: number[], extra: { costOk?: boolean } = {}) {
    setBusy(true); setMsg(null);
    try {
      const r = await fetch(`/api/combinado/${encodeURIComponent(token)}`, { method: "POST", cache: "no-store", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ key: replyKey, name, choices: picked, costOk: extra.costOk ?? costOk !== false, minPeople: view?.status === "open" && min ? Number(min) : null, brings }) });
      const j = await r.json().catch(() => null);
      if (!r.ok) throw new Error(j?.error ?? "Não foi possível enviar agora. Tente de novo.");
      try { localStorage.setItem(store, j.key); } catch { /* storage unavailable */ }
      setEditing(false); await load(j.key); window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (e) { setMsg(e instanceof TypeError ? "Sem conexão. Confira a internet e tente de novo." : (e as Error).message); } finally { setBusy(false); }
  }
  async function leave() {
    if (!replyKey) return;
    setBusy(true); setMsg(null);
    const r = await fetch(`/api/combinado/${encodeURIComponent(token)}`, { method: "DELETE", cache: "no-store", headers: { "x-reply-key": replyKey } }).catch(() => null);
    setBusy(false); setConfirmLeave(false);
    if (!r?.ok) { setMsg("Não foi possível apagar agora. Tente de novo."); return; }
    try { localStorage.removeItem(store); } catch { /* storage unavailable */ }
    setName(""); setChoices([]); setCostOk(null); setMin(""); setBrings(""); setEditing(false);
    await load(null); setMsg("Sua resposta foi apagada.");
  }

  const shell = (children: React.ReactNode) => <main className="min-h-dvh bg-[#0C0816] px-3 pb-16 pt-6 text-white"><p className="mb-5 text-center text-sm font-extrabold tracking-[0.3em]">MYRYRA</p>{children}</main>;
  if (state === "loading") return shell(<p role="status" className="text-center text-sm text-slate-300">Abrindo o combinado...</p>);
  if (state === "offline") return shell(<div className={box + " text-center"}><p>Não foi possível abrir agora.</p><button type="button" onClick={() => void load(replyKey)} className="mt-4 min-h-12 rounded-xl bg-emerald-500 px-6 font-semibold text-emerald-950">Tentar de novo</button></div>);
  if (state === "missing" || !view) return shell(<div className={box + " text-center"}><h1 className="text-xl font-bold">Este combinado não está mais disponível</h1><p className="mt-2 text-sm text-slate-300">Ele pode ter passado ou sido cancelado. Pergunte a quem enviou o link.</p></div>);

  const { me } = view, closed = view.status === "closed", at = closed && view.chosen ? view.options[view.chosen - 1] : null;
  const past = at ? Date.parse(at) < Date.parse(new Date().toISOString()) : false;
  const nameField = <label className="mt-4 block text-sm">Seu nome<input className={field + " mt-1"} value={name} maxLength={40} autoComplete="given-name" placeholder="Como o grupo te conhece" onChange={e => setName(e.target.value)} /></label>;
  const bringsField = <label className="mt-4 block text-sm">O que você leva? <span className="text-slate-400">(opcional, o grupo vê)</span><input className={field + " mt-1"} value={brings} maxLength={60} placeholder="Ex.: carvão, sobremesa" onChange={e => setBrings(e.target.value)} /></label>;
  const note = msg && <p role="alert" className="mt-4 rounded-xl border border-amber-300/40 p-3 text-sm text-amber-100">{msg}</p>;
  const leaveBlock = me && (confirmLeave
    ? <button type="button" disabled={busy} onClick={() => void leave()} className="mt-3 min-h-11 w-full text-sm font-semibold text-rose-200 underline">{closed ? "Confirmar: não vou mais" : "Confirmar: apagar minha resposta"}</button>
    : <button type="button" onClick={() => setConfirmLeave(true)} className="mt-3 min-h-11 w-full text-sm text-slate-400 underline">{closed && me.included ? "Não posso mais ir" : "Apagar minha resposta"}</button>);
  const facts = <ul className="mt-3 space-y-1 text-sm text-slate-200">
    {view.place && <li>📍 {view.place}</li>}
    {view.costCents !== null && <li>💰 {brl(view.costCents)} por pessoa</li>}
    {!closed && <li>👥 Sai com {view.minPeople} pessoas ou mais</li>}
    {!closed && <li>⏳ Responda até {ddmm(view.replyBy)}</li>}
    {view.note && <li className="whitespace-pre-wrap">💬 {view.note}</li>}
  </ul>;

  if (closed && at) {
    const cal = calendarLinks({ title: view.title, place: view.place, at, uid: token });
    return shell(<div className={box}>
      <p className="text-center text-4xl" aria-hidden="true">✅</p>
      <h1 className="mt-2 text-center text-2xl font-extrabold">Tá combinado!</h1>
      <p className="mt-1 text-center text-lg">{view.title}</p>
      <p className="mt-3 rounded-xl bg-emerald-500/15 p-3 text-center text-lg font-bold text-emerald-100">{whenPt(at)}</p>
      {facts}
      <h2 className="mt-5 font-bold">Quem vai ({view.going?.length ?? 0})</h2>
      <ul className="mt-2 space-y-1 text-sm">{view.going?.map((p, i) => <li key={i} className="flex justify-between gap-3 border-b border-white/5 py-2"><span className="min-w-0 break-words">{p.name}</span>{p.brings && <span className="text-right text-slate-300">leva {p.brings}</span>}</li>)}</ul>
      {!past && (me?.included ? <>
        <div className="mt-5 grid grid-cols-2 gap-2">
          <a href={cal.google} target="_blank" rel="noopener noreferrer" className="flex min-h-12 items-center justify-center rounded-xl bg-emerald-500 px-2 text-center text-sm font-semibold text-emerald-950">Google Agenda</a>
          <a href={cal.ics} download="combinado.ics" className="flex min-h-12 items-center justify-center rounded-xl border border-emerald-300/40 px-2 text-center text-sm font-semibold text-emerald-100">Outra agenda</a>
        </div>
        {leaveBlock}
      </> : <div className="mt-5 border-t border-white/10 pt-4">
        <p className="font-semibold">{me ? "Você não entrou nesta data." : "Quer ir também?"}</p>
        <p className="text-sm text-slate-300">Ainda dá para entrar no grupo.</p>
        {nameField}{bringsField}
        <button type="button" disabled={busy || !name.trim()} onClick={() => void send([...new Set([...(me?.choices ?? []), view.chosen!])], { costOk: true })} className="mt-4 min-h-12 w-full rounded-xl bg-emerald-500 font-semibold text-emerald-950 disabled:opacity-50">{busy ? "Enviando..." : view.costCents !== null ? `Vou (${brl(view.costCents)})` : "Eu vou"}</button>
      </div>)}
      {note}
      <div className="mt-6 rounded-2xl border border-violet-400/30 p-4 text-center">
        <p className="text-sm">Tem outro “vamos marcar” parado?</p>
        <Link href="/login?mode=signup&next=%2Fcombinado" className="mt-2 inline-flex min-h-11 items-center rounded-xl border border-violet-300/50 px-4 text-sm font-semibold text-violet-100">Criar meu combinado grátis</Link>
      </div>
    </div>);
  }

  if (me && !editing) return shell(<div className={box}>
    <h1 className="text-xl font-extrabold">{me.choices.length ? "Resposta enviada" : "Tudo bem, fica para a próxima"}, {me.name}!</h1>
    <p className="mt-1 text-slate-200">{view.title}</p>
    {me.choices.length > 0 && <><p className="mt-4 text-sm text-slate-300">Você pode:</p><ul className="mt-1 space-y-1">{me.choices.map(c => <li key={c}>✓ {whenPt(view.options[c - 1])}</li>)}</ul></>}
    <p className="mt-4 rounded-xl bg-white/[0.05] p-3 text-sm">{view.answered === 1 ? "Você foi a primeira pessoa a responder." : `${view.answered} pessoas já responderam.`} Quando fechar, a data aparece neste mesmo link.</p>
    {note}
    <button type="button" onClick={() => { setMsg(null); setEditing(true); }} className="mt-4 min-h-12 w-full rounded-xl border border-emerald-300/40 font-semibold text-emerald-100">Mudar minha resposta</button>
    {leaveBlock}
  </div>);

  const needCost = view.costCents !== null && costOk === null;
  return shell(<div className={box}>
    <p className="text-sm text-emerald-200">{view.from} está chamando</p>
    <h1 className="mt-1 text-2xl font-extrabold">{view.title}</h1>
    {facts}
    <fieldset className="mt-5"><legend className="font-bold">Quando você pode?</legend>
      <div className="mt-2 space-y-2">{view.options.map((o, i) => { const n = i + 1, on = choices.includes(n), late = Date.parse(o) < Date.parse(new Date().toISOString()); return (
        <button key={o} type="button" role="checkbox" aria-checked={on} disabled={late} onClick={() => setChoices(c => on ? c.filter(x => x !== n) : [...c, n])} className={`flex min-h-12 w-full items-center gap-3 rounded-xl border px-3 text-left disabled:opacity-40 ${on ? "border-emerald-300 bg-emerald-500/20" : "border-white/15"}`}>
          <span aria-hidden="true" className={`grid h-6 w-6 shrink-0 place-items-center rounded-md border-2 text-sm ${on ? "border-emerald-300 text-emerald-200" : "border-white/30"}`}>{on ? "✓" : ""}</span>{whenPt(o)}
        </button>); })}</div>
    </fieldset>
    {view.costCents !== null && <fieldset className="mt-5"><legend className="font-bold">{brl(view.costCents)} cabe para você?</legend>
      <div className="mt-2 grid grid-cols-2 gap-2">{([[true, "Cabe"], [false, "Agora não"]] as const).map(([v, l]) => <button key={l} type="button" aria-pressed={costOk === v} onClick={() => setCostOk(v)} className={`min-h-12 rounded-xl border font-semibold ${costOk === v ? "border-emerald-300 bg-emerald-500/20" : "border-white/15"}`}>{l}</button>)}</div>
    </fieldset>}
    <label className="mt-5 block text-sm">Só vou se forem pelo menos...
      <select className={field + " mt-1"} value={min} onChange={e => setMin(e.target.value)}><option value="">Tanto faz</option>{Array.from({ length: 18 }, (_, i) => i + 3).map(n => <option key={n} value={n}>{n} pessoas</option>)}</select></label>
    {nameField}{bringsField}
    <p className="mt-4 rounded-xl bg-white/[0.05] p-3 text-xs leading-relaxed text-slate-300">🔒 {view.from} vê seu nome, mas a MYRYRA não mostra suas datas, o valor nem a condição a ninguém. Em grupo pequeno, alguém pode deduzir. Se você entrar, seu nome e o que você leva aparecem para quem tem o link. As respostas são apagadas 7 dias depois do evento, ou 30 dias depois da última data se nada fechar. <a href="/privacidade" className="underline">Privacidade</a></p>
    {note}
    <button type="button" disabled={busy || !name.trim() || !choices.length || needCost} onClick={() => void send(choices)} className="mt-4 min-h-12 w-full rounded-xl bg-emerald-500 text-base font-bold text-emerald-950 disabled:opacity-50">{busy ? "Enviando..." : "Enviar resposta"}</button>
    {!busy && (!name.trim() || !choices.length || needCost) && <p className="mt-2 text-center text-xs text-slate-400">{!choices.length ? "Marque ao menos uma data." : needCost ? "Diga se o valor cabe." : "Escreva seu nome."}</p>}
    <button type="button" disabled={busy || !name.trim()} onClick={() => void send([])} className="mt-3 min-h-11 w-full text-sm text-slate-300 underline disabled:opacity-50">Não posso em nenhuma data</button>
    {me && <button type="button" onClick={() => { setEditing(false); void load(replyKey); }} className="mt-1 min-h-11 w-full text-sm text-slate-400">Voltar sem mudar</button>}
  </div>);
}
