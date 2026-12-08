"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";

type Msg = { role: "user" | "assistant"; content: string; safety?: boolean };
type Status = { available: boolean; consented?: boolean; memory?: string[]; proactive?: boolean; messages?: Msg[] };

const HELP_LINKS = [
  { label: "📞 CVV 188", href: "tel:188" }, { label: "💬 Chat do CVV", href: "https://cvv.org.br" },
  { label: "🚑 SAMU 192", href: "tel:192" }, { label: "🚓 Polícia 190", href: "tel:190" },
];

/** MIKA Companheira (etapas 1 e 2): consent (18+), conversation, visible memory and "Apagar tudo". */
export default function CompanionChat() {
  const [status, setStatus] = useState<Status | null>(null);
  const [messages, setMessages] = useState<Msg[]>([]);
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [adult, setAdult] = useState(false);
  const [showMemory, setShowMemory] = useState(false);
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let alive = true;
    fetch("/api/mika/companion", { cache: "no-store" }).then(r => r.ok ? r.json() : null).then((j: Status | null) => {
      if (!alive || !j) return;
      setStatus(j); setMessages(j.messages ?? []);
    }).catch(() => undefined);
    return () => { alive = false; };
  }, []);
  useEffect(() => { endRef.current?.scrollIntoView({ block: "end", behavior: "smooth" }); }, [messages, busy]);

  async function put(body: Record<string, unknown>) {
    const res = await fetch("/api/mika/companion", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }).catch(() => null);
    const out = res ? await res.json().catch(() => null) : null;
    if (!res?.ok) setError(out?.error ?? "Não foi possível salvar agora.");
    return Boolean(res?.ok);
  }
  async function consent() { if (await put({ consent: true, adult: true })) setStatus(s => ({ ...s!, consented: true })); }
  async function send(e: FormEvent) {
    e.preventDefault();
    const text = draft.trim();
    if (!text || busy) return;
    setDraft(""); setError(""); setBusy(true);
    setMessages(m => [...m, { role: "user", content: text }]);
    const res = await fetch("/api/mika/companion", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ message: text }) }).catch(() => null);
    const out = res ? await res.json().catch(() => null) : null;
    if (out?.reply) setMessages(m => [...m, { role: "assistant", content: out.reply, safety: Boolean(out.safety) }]);
    else setError(out?.error ?? "Não consegui responder agora. Tenta de novo?");
    setBusy(false);
  }
  async function forget(item: string) {
    const next = (status?.memory ?? []).filter(i => i !== item);
    if (await put({ memory: next })) setStatus(s => ({ ...s!, memory: next }));
  }
  async function wipe() {
    const res = await fetch("/api/mika/companion", { method: "DELETE" }).catch(() => null);
    if (res?.ok) { setMessages([]); setStatus(s => ({ ...s!, memory: [] })); setShowMemory(false); } else setError("Não foi possível apagar agora.");
  }

  if (!status) return <p className="p-4 text-xs text-slate-400">Carregando...</p>;
  if (!status.available) return <p className="p-4 text-sm text-slate-300">O modo Conversar ainda está em teste com um grupo pequeno. Em breve para todos! 💜</p>;

  if (!status.consented) return (
    <div className="space-y-3 overflow-y-auto p-4 text-sm">
      <p className="font-semibold">Antes de conversar, um combinado 💜</p>
      <p className="text-slate-300">Eu sou a MIKA, uma inteligência artificial. Posso conversar, comemorar suas conquistas e te apoiar no dia a dia. Não substituo pessoas nem profissionais de saúde. Se você estiver em perigo, eu vou te indicar ajuda humana na hora.</p>
      <p className="text-xs text-slate-400">Guardo nossas conversas por 30 dias e um pequeno resumo do que você me conta (sonhos, conquistas). Você vê e apaga tudo quando quiser.</p>
      <label className="flex items-start gap-2 text-xs"><input type="checkbox" checked={adult} onChange={e => setAdult(e.target.checked)} className="mt-0.5" /> Tenho 18 anos ou mais</label>
      <button type="button" disabled={!adult} onClick={() => void consent()} className="min-h-11 w-full rounded-xl bg-violet-600 font-semibold disabled:opacity-50">Combinado</button>
      {error && <p role="alert" className="text-xs text-rose-300">{error}</p>}
    </div>
  );

  return (
    <>
      <div className="flex items-center justify-between gap-2 border-b border-white/10 px-4 py-2 text-xs">
        <span className="text-slate-400">Conversa com a MIKA · você está no controle</span>
        <button type="button" onClick={() => setShowMemory(v => !v)} aria-expanded={showMemory} className="rounded-lg border border-white/15 px-2 py-1 hover:bg-white/10">🧠 O que ela lembra</button>
      </div>
      {showMemory && (
        <div className="space-y-2 border-b border-white/10 bg-white/[0.03] p-3 text-xs">
          {(status.memory ?? []).length === 0 ? <p className="text-slate-400">Ainda não guardei nada sobre você.</p> : (
            <ul className="space-y-1">{status.memory!.map(item => <li key={item} className="flex items-center gap-2"><span className="min-w-0 flex-1">• {item}</span><button type="button" onClick={() => void forget(item)} aria-label={`Esquecer: ${item}`} className="rounded px-1.5 text-slate-400 hover:bg-white/10">✕</button></li>)}</ul>
          )}
          <label className="flex items-center gap-2"><input type="checkbox" checked={status.proactive !== false} onChange={e => { const v = e.target.checked; void put({ proactive: v }).then(ok => ok && setStatus(s => ({ ...s!, proactive: v }))); }} /> A MIKA pode puxar conversa (no máximo 1 vez por dia)</label>
          <button type="button" onClick={() => void wipe()} className="rounded-lg border border-rose-300/40 px-2 py-1 text-rose-200 hover:bg-rose-500/10">Apagar tudo</button>
        </div>
      )}
      <div role="log" aria-live="polite" className="min-h-0 flex-1 space-y-3 overflow-y-auto p-4">
        {messages.length === 0 && <p className="mr-6 rounded-2xl rounded-bl-sm bg-white/[0.06] px-3 py-2">Oi! Como você está hoje? Pode me contar do seu dia, de uma conquista ou de algo que está pesando. 💜</p>}
        {messages.map((m, i) => m.role === "user"
          ? <p key={i} className="ml-8 whitespace-pre-line rounded-2xl rounded-br-sm bg-violet-600/60 px-3 py-2 text-white">{m.content}</p>
          : <div key={i} className={`mr-6 rounded-2xl rounded-bl-sm px-3 py-2 ${m.safety ? "border border-amber-300/40 bg-amber-400/10" : "bg-white/[0.06]"}`}>
              <p className="whitespace-pre-line">{m.content}</p>
              {m.safety && <div className="mt-2 flex flex-wrap gap-2">{HELP_LINKS.map(l => <a key={l.href} href={l.href} target={l.href.startsWith("http") ? "_blank" : undefined} rel="noopener noreferrer" className="rounded-lg bg-amber-300 px-2.5 py-1.5 text-xs font-semibold text-amber-950">{l.label}</a>)}</div>}
            </div>)}
        {busy && <p className="mr-6 w-16 rounded-2xl bg-white/[0.06] px-3 py-2 text-slate-400" aria-label="MIKA digitando">•••</p>}
        {error && <p role="alert" className="text-xs text-rose-300">{error}</p>}
        <div ref={endRef} />
      </div>
      <form onSubmit={e => void send(e)} className="flex gap-2 border-t border-white/10 p-3">
        <input aria-label="Converse com a MIKA" value={draft} maxLength={1500} onChange={e => setDraft(e.target.value)} placeholder="Como foi seu dia?" className="h-10 min-w-0 flex-1 rounded-xl border border-white/15 bg-white/[0.04] px-3 text-sm" />
        <button type="submit" disabled={!draft.trim() || busy} className="h-10 rounded-xl bg-violet-600 px-4 font-semibold disabled:opacity-50">Enviar</button>
      </form>
    </>
  );
}
