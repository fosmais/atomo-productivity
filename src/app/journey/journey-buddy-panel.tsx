"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

type Buddy = { id: string; invite_token: string | null; display_name: string; show_title: boolean; created_at: string; accepted_at: string | null };

// Dupla de meta (E4) — owner: invite up to 3 people to follow verified progress only.
export default function JourneyBuddyPanel({ journeyId }: { journeyId: string }) {
  const endpoint = `/api/journeys/${encodeURIComponent(journeyId)}/buddies`;
  const [buddies, setBuddies] = useState<Buddy[]>([]);
  const [name, setName] = useState("");
  const [showTitle, setShowTitle] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [reload, setReload] = useState(0);

  useEffect(() => {
    let alive = true;
    fetch(endpoint, { cache: "no-store" }).then(r => (r.ok ? r.json() : null))
      .then(data => { if (alive && Array.isArray(data?.buddies)) setBuddies(data.buddies as Buddy[]); }).catch(() => {});
    return () => { alive = false; };
  }, [endpoint, reload]);

  const linkFor = (token: string) => (typeof window === "undefined" ? "" : `${window.location.origin}/dupla/${token}`);

  async function invite() {
    setBusy(true); setMessage(null);
    try {
      const response = await fetch(endpoint, { method: "POST", headers: { "Content-Type": "application/json" }, cache: "no-store", body: JSON.stringify({ displayName: name.trim(), showTitle }) });
      const data = await response.json().catch(() => null);
      if (!response.ok) throw new Error(data?.error ?? "Não foi possível criar o convite.");
      setMessage("Convite criado. Envie o link para a pessoa que vai te acompanhar.");
      setReload(n => n + 1);
    } catch (error) { setMessage(error instanceof Error ? error.message : "Não foi possível criar o convite."); }
    finally { setBusy(false); }
  }

  async function end(id: string) {
    setBusy(true); setMessage(null);
    try {
      const response = await fetch(`/api/buddies/${encodeURIComponent(id)}`, { method: "DELETE", cache: "no-store" });
      if (!response.ok) throw new Error("Não foi possível encerrar.");
      setMessage("Encerrado. A pessoa não vê mais o seu progresso.");
      setReload(n => n + 1);
    } catch (error) { setMessage(error instanceof Error ? error.message : "Não foi possível encerrar."); }
    finally { setBusy(false); }
  }

  return (
    <section aria-label="Dupla de meta" className="mt-5 rounded-2xl border border-emerald-400/30 bg-emerald-950/10 p-4">
      <p className="text-sm font-semibold text-white">Dupla de meta</p>
      <p className="text-xs text-violet-200">Convide até 3 pessoas para acompanhar só o seu progresso verificado. Elas não veem agenda, respostas nem detalhes das missões.</p>
      {buddies.length > 0 && (
        <ul className="mt-3 space-y-2">
          {buddies.map(b => (
            <li key={b.id} className="rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-xs text-slate-200">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span>{b.accepted_at ? "✅ Acompanhando você" : "⏳ Convite aguardando aceite"}{b.show_title ? " · título visível" : ""}</span>
                <button type="button" disabled={busy} onClick={() => void end(b.id)} className="rounded-lg border border-red-400/40 px-2 py-1 text-[11px] text-red-200">{b.accepted_at ? "Encerrar" : "Cancelar convite"}</button>
              </div>
              {b.invite_token && (
                <div className="mt-2 flex flex-wrap gap-2">
                  <button type="button" onClick={() => void navigator.clipboard.writeText(linkFor(b.invite_token!)).then(() => setMessage("Link copiado.")).catch(() => setMessage(linkFor(b.invite_token!)))} className="rounded-lg border border-white/20 px-2 py-1 text-[11px]">Copiar link</button>
                  <a href={`https://wa.me/?text=${encodeURIComponent("Quer ser minha dupla de meta na MYRYRA? " + linkFor(b.invite_token))}`} target="_blank" rel="noopener noreferrer" className="rounded-lg border border-emerald-400/40 px-2 py-1 text-[11px] text-emerald-200">WhatsApp</a>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
      {buddies.length < 3 && (
        <div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-slate-200">
          <input aria-label="Como você quer aparecer" value={name} maxLength={40} onChange={e => setName(e.target.value)} placeholder="Seu primeiro nome" className="w-40 rounded-lg border border-white/20 bg-black/30 px-3 py-2 text-sm text-white" />
          <label className="flex items-center gap-1"><input type="checkbox" checked={showTitle} onChange={e => setShowTitle(e.target.checked)} /> mostrar o título da jornada</label>
          <button type="button" disabled={busy || !name.trim()} onClick={() => void invite()} className="rounded-lg bg-emerald-600 px-3 py-2 text-xs font-semibold text-white disabled:opacity-50">{busy ? "Criando..." : "Criar convite"}</button>
        </div>
      )}
      {message && <p role="status" className="mt-2 text-xs text-emerald-100">{message} {/conheça os planos|planos Pro/i.test(message) && <Link href="/planos" className="font-semibold underline">Ver planos</Link>}</p>}
    </section>
  );
}
