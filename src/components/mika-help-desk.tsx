"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { fallbackHelpAnswer } from "@/lib/support/mika-knowledge";

type Msg = { role: "user" | "assistant"; text: string };
type TicketDraft = { subject: string; summary: string; category: "general" | "billing" };

const SUGGESTIONS_GUEST = ["Quais são os planos?", "Como funciona o Modo Concurso?", "Posso pagar com Pix?"];
const SUGGESTIONS_USER = ["Não consigo concluir uma missão", "Como gero meu certificado?", "Quero falar com o suporte"];

/** MIKA help desk: answers first, and opens a support ticket (with the user's confirmation) when needed. */
export default function MikaHelpDesk({ page, onStartFree }: { page: string; onStartFree?: () => void }) {
  const [open, setOpen] = useState(false);
  const [authed, setAuthed] = useState<boolean | null>(null);
  const [messages, setMessages] = useState<Msg[]>([]);
  const [draft, setDraft] = useState("");
  const [loading, setLoading] = useState(false);
  const [ticket, setTicket] = useState<TicketDraft | null>(null);
  const [sending, setSending] = useState(false);
  const [protocol, setProtocol] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open || authed !== null) return;
    fetch("/api/support/tickets", { cache: "no-store" }).then(r => setAuthed(r.ok)).catch(() => setAuthed(false));
  }, [open, authed]);
  useEffect(() => { if (open) endRef.current?.scrollIntoView({ block: "end", behavior: "smooth" }); }, [messages, ticket, protocol, open]);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    window.addEventListener("keydown", onKey); return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  async function ask(question: string) {
    if (loading) return;
    const next: Msg[] = [...messages, { role: "user", text: question }];
    setMessages(next); setLoading(true); setError(null); setProtocol(null);
    let reply = fallbackHelpAnswer(question).answer;
    let suggestion: TicketDraft | null = null;
    try {
      if (authed) {
        const r = await fetch("/api/support/mika", { method: "POST", headers: { "Content-Type": "application/json" }, cache: "no-store", body: JSON.stringify({ messages: next.slice(-8), page }) });
        const data = await r.json().catch(() => null);
        if (r.ok && data?.answer) {
          reply = data.answer;
          if (data.needsTicket && data.ticket) suggestion = { subject: data.ticket.subject, summary: data.ticket.summary, category: data.category === "billing" ? "billing" : "general" };
        }
      } else {
        const r = await fetch("/api/public/myka", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ question }) });
        const data = await r.json().catch(() => null);
        if (r.ok && typeof data?.reply === "string") reply = data.reply;
      }
    } catch { /* fallback answer stays */ }
    if (!suggestion && authed) {
      const fb = fallbackHelpAnswer(question);
      if (fb.needsTicket) suggestion = { subject: question.slice(0, 80), summary: next.filter(m => m.role === "user").map(m => m.text).join("\n").slice(0, 1200), category: fb.category };
    }
    setMessages(m => [...m, { role: "assistant", text: reply }]);
    setTicket(suggestion);
    setLoading(false);
  }

  function submit(e: FormEvent) {
    e.preventDefault();
    const q = draft.trim().slice(0, 500);
    if (!q) return;
    setDraft(""); void ask(q);
  }

  async function openTicket() {
    if (!ticket) return;
    setSending(true); setError(null);
    try {
      const transcript = messages.map(m => `${m.role === "user" ? "Usuário" : "MIKA"}: ${m.text}`).join("\n");
      const message = `${ticket.summary}\n\n— Conversa com a MIKA —\n${transcript}`.slice(0, 1500);
      const r = await fetch("/api/support/tickets", { method: "POST", headers: { "Content-Type": "application/json" }, cache: "no-store", body: JSON.stringify({ subject: ticket.subject, message, category: ticket.category }) });
      const data = await r.json().catch(() => null);
      if (!r.ok || !data?.protocol) throw new Error(data?.error ?? "Não foi possível abrir o chamado.");
      setProtocol(data.protocol); setTicket(null);
      setMessages(m => [...m, { role: "assistant", text: `Chamado aberto! Protocolo ${data.protocol}. Nosso time vai responder por e-mail e você acompanha pelo painel.` }]);
    } catch (err) { setError(err instanceof Error ? err.message : "Não foi possível abrir o chamado."); }
    finally { setSending(false); }
  }

  const suggestions = authed ? SUGGESTIONS_USER : SUGGESTIONS_GUEST;
  const welcome: Msg = { role: "assistant", text: authed ? "Oi! Sou a MIKA 💜 Me conte o que está acontecendo. Se eu não resolver, abro um chamado com o nosso time pra você." : "Oi! Sou a MIKA 💜 Posso tirar dúvidas sobre a MYRYRA, os planos e como começar." };
  const shown = authed === null ? messages : [welcome, ...messages];
  return (
    <div className="fixed bottom-[calc(6.5rem+env(safe-area-inset-bottom))] right-4 z-50 lg:bottom-6 lg:right-6">
      {open && (
        <section id="mika-help-desk" role="dialog" aria-label="Ajuda e suporte da MIKA" className="mb-3 flex h-[min(600px,calc(100dvh-9rem))] w-[min(92vw,400px)] flex-col overflow-hidden rounded-2xl border border-violet-400/35 bg-[#100d22] text-sm text-slate-100 shadow-2xl shadow-violet-950/60">
          <header className="flex items-center gap-3 border-b border-white/10 px-4 py-3">
            <img src="/myka-transparente.png" alt="" className="h-9 w-9 rounded-full bg-violet-500/15 object-contain" />
            <div className="min-w-0 flex-1"><p className="font-semibold">MIKA</p><p className="text-xs text-emerald-300">● {authed ? "Resolve dúvidas e abre chamados" : "Tira dúvidas sobre a MYRYRA"}</p></div>
            <button type="button" onClick={() => setOpen(false)} aria-label="Fechar ajuda" className="rounded-lg px-2 py-1 text-slate-300 hover:bg-white/10">✕</button>
          </header>
          <div role="log" aria-live="polite" className="min-h-0 flex-1 space-y-3 overflow-y-auto p-4">
            {shown.map((m, i) => <p key={i} className={m.role === "user" ? "ml-8 rounded-2xl rounded-br-sm bg-violet-600/60 px-3 py-2 text-white" : "mr-6 rounded-2xl rounded-bl-sm bg-white/[0.06] px-3 py-2"}>{m.text}</p>)}
            {loading && <p className="mr-6 w-16 rounded-2xl bg-white/[0.06] px-3 py-2 text-slate-400" aria-label="MIKA digitando">•••</p>}
            {ticket && authed && (
              <div className="rounded-2xl border border-amber-300/40 bg-amber-300/10 p-3">
                <p className="text-xs font-semibold uppercase tracking-wider text-amber-200">Abrir chamado com o time</p>
                <label className="mt-2 block text-xs text-slate-300">Assunto<input value={ticket.subject} maxLength={160} onChange={e => setTicket({ ...ticket, subject: e.target.value })} className="mt-1 h-9 w-full rounded-lg border border-white/15 bg-black/30 px-2 text-sm text-white" /></label>
                <label className="mt-2 block text-xs text-slate-300">Resumo<textarea value={ticket.summary} maxLength={1200} rows={4} onChange={e => setTicket({ ...ticket, summary: e.target.value })} className="mt-1 w-full rounded-lg border border-white/15 bg-black/30 p-2 text-sm text-white" /></label>
                <p className="mt-1 text-[11px] text-slate-400">A conversa acima vai junto. Não inclua senhas ou dados de cartão.</p>
                <div className="mt-2 flex gap-2">
                  <button type="button" disabled={sending || ticket.subject.trim().length < 3 || ticket.summary.trim().length < 10} onClick={() => void openTicket()} className="h-9 flex-1 rounded-lg bg-amber-400 font-semibold text-slate-900 disabled:opacity-50">{sending ? "Abrindo..." : "Abrir chamado"}</button>
                  <button type="button" onClick={() => setTicket(null)} className="h-9 rounded-lg border border-white/15 px-3 text-slate-300">Agora não</button>
                </div>
              </div>
            )}
            {!authed && authed !== null && messages.length > 1 && (
              <p className="rounded-xl bg-white/[0.04] p-3 text-xs text-slate-300">Para abrir um chamado, <Link href="/login" className="font-semibold text-violet-300 underline">entre na sua conta</Link> ou escreva para <a href="mailto:support@myryra.com" className="text-violet-300 underline">support@myryra.com</a>.</p>
            )}
            {protocol && <p className="text-center text-xs text-emerald-300">✓ Protocolo {protocol}</p>}
            {error && <p role="alert" className="text-xs text-rose-300">{error}</p>}
            <div ref={endRef} />
          </div>
          <div className="border-t border-white/10 p-3">
            {messages.length === 0 && <div className="mb-2 flex flex-wrap gap-2">{suggestions.map(s => <button key={s} type="button" onClick={() => void ask(s)} className="rounded-full border border-violet-400/30 px-3 py-1 text-xs text-violet-200 hover:bg-violet-600/20">{s}</button>)}</div>}
            {!authed && onStartFree && <button type="button" onClick={() => { setOpen(false); onStartFree(); }} className="mb-2 h-9 w-full rounded-lg bg-white/[0.06] text-xs font-semibold text-violet-100 hover:bg-white/10">Criar minha conta grátis</button>}
            <form onSubmit={submit} className="flex gap-2">
              <input aria-label="Escreva para a MIKA" value={draft} maxLength={500} onChange={e => setDraft(e.target.value)} placeholder={authed ? "Descreva sua dúvida ou problema..." : "Pergunte à MIKA..."} className="h-10 min-w-0 flex-1 rounded-xl border border-white/15 bg-white/[0.04] px-3 text-base text-white outline-none focus:border-violet-400" />
              <button type="submit" disabled={!draft.trim() || loading} className="h-10 rounded-xl bg-violet-600 px-4 font-semibold disabled:opacity-50">Enviar</button>
            </form>
            <p className="mt-2 text-[11px] text-slate-500">Nunca informe senhas, códigos de verificação ou dados de cartão.{authed && <> · <Link href="/dashboard#vyra-ai" className="text-violet-300 underline">Conversa completa com a MIKA</Link></>}</p>
          </div>
        </section>
      )}
      <div className="flex justify-end">
        <button type="button" aria-expanded={open} aria-controls="mika-help-desk" onClick={() => setOpen(v => !v)} className="rounded-full border border-violet-300/40 bg-gradient-to-r from-violet-600 to-fuchsia-600 px-5 py-3 text-sm font-semibold text-white shadow-lg shadow-violet-900/50 transition hover:scale-[1.03]">{open ? "✕ Fechar" : "✦ MIKA"}</button>
      </div>
    </div>
  );
}
