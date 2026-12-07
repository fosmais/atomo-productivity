"use client";

import { useEffect, useState } from "react";

/** Personal subscription link so appointments, missions and lessons show up in Outlook, Apple Calendar or Google Calendar. */
export default function CalendarFeedPanel() {
  const [active, setActive] = useState<boolean | null>(null);
  const [url, setUrl] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  useEffect(() => {
    let alive = true;
    fetch("/api/calendar/feed", { cache: "no-store" })
      .then(r => r.json().then(j => ({ ok: r.ok, j })))
      .then(({ ok, j }) => { if (alive) setActive(ok ? Boolean(j.active) : false); })
      .catch(() => { if (alive) setActive(false); });
    return () => { alive = false; };
  }, []);

  async function create() {
    if (busy) return;
    if (active && !window.confirm("Gerar um novo link desativa o anterior. Os calendários que usam o link antigo param de atualizar. Continuar?")) return;
    setBusy(true); setMessage("");
    try {
      const r = await fetch("/api/calendar/feed", { method: "POST" });
      const j = await r.json();
      if (!r.ok || typeof j.url !== "string") throw new Error(j.error || "Não foi possível criar o link.");
      setUrl(j.url); setActive(true);
    } catch (e) { setMessage(e instanceof Error ? e.message : "Falha ao criar o link."); }
    finally { setBusy(false); }
  }
  async function revoke() {
    if (busy) return;
    setBusy(true); setMessage("");
    try {
      const r = await fetch("/api/calendar/feed", { method: "DELETE" });
      if (!r.ok) throw new Error("Não foi possível desativar o link.");
      setUrl(""); setActive(false); setMessage("Link desativado. Os calendários deixam de receber atualizações.");
    } catch (e) { setMessage(e instanceof Error ? e.message : "Falha ao desativar."); }
    finally { setBusy(false); }
  }
  async function copy() {
    try { await navigator.clipboard.writeText(url); setMessage("Link copiado."); }
    catch { setMessage("Selecione o link e copie manualmente."); }
  }

  return (
    <section aria-labelledby="calendar-feed-title" className="mt-4 rounded-2xl border border-sky-400/30 bg-sky-500/5 p-4">
      <h3 id="calendar-feed-title" className="text-sm font-bold text-sky-100">📲 Sua agenda MYRYRA no celular (Google, iPhone ou Outlook)</h3>
      <p className="mt-1 text-xs text-slate-300">Gere um link pessoal e assine no seu calendário. Compromissos (inclusive os criados pela MIKA), missões com data e aulas aparecem lá e se atualizam sozinhos. Basta fazer uma vez.</p>
      {url ? <div className="mt-3 space-y-3">
        <input readOnly value={url} aria-label="Seu link de agenda" onFocus={e => e.currentTarget.select()} className="w-full rounded-lg border border-white/15 bg-slate-950 p-2 text-xs text-slate-100" />
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => void copy()} className="min-h-10 rounded-lg bg-sky-500 px-3 text-sm font-semibold text-sky-950">Copiar link</button>
          <a href={url.replace(/^https?:/, "webcal:")} className="inline-flex min-h-10 items-center rounded-lg border border-sky-300/40 px-3 text-sm text-sky-100">Abrir no calendário do aparelho</a>
        </div>
        <details className="rounded-lg bg-slate-950/50 p-3 text-xs text-slate-300">
          <summary className="cursor-pointer text-sky-100">Como adicionar</summary>
          <ul className="mt-2 space-y-1.5">
            <li><strong>Outlook:</strong> Calendário → Adicionar calendário → Assinar da web → cole o link.</li>
            <li><strong>Google Agenda (computador):</strong> Outras agendas → + → Do URL → cole o link.</li>
            <li><strong>iPhone/Mac:</strong> toque em “Abrir no calendário do aparelho” e confirme a assinatura.</li>
          </ul>
          <p className="mt-2">Cada calendário atualiza no próprio ritmo (de minutos a algumas horas).</p>
        </details>
        <p className="text-[11px] text-amber-200/90">Guarde o link com cuidado: quem tiver o link vê os títulos das suas missões e aulas. Você pode desativá-lo quando quiser.</p>
      </div> : <div className="mt-3 flex flex-wrap gap-2">
        <button type="button" disabled={busy || active === null} onClick={() => void create()} className="min-h-10 rounded-lg bg-sky-500 px-3 text-sm font-semibold text-sky-950 disabled:opacity-50">{busy ? "Gerando..." : active ? "Gerar novo link" : "Gerar meu link"}</button>
        {active && <span className="self-center text-xs text-slate-400">Você já tem um link ativo. Por segurança ele não é exibido de novo.</span>}
      </div>}
      {active && <button type="button" disabled={busy} onClick={() => void revoke()} className="mt-3 text-xs text-rose-200 underline">Desativar link</button>}
      {message && <p role="status" className="mt-2 text-xs text-sky-100">{message}</p>}
    </section>
  );
}
