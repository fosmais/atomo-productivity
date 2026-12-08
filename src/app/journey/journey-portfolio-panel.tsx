"use client";

import { useEffect, useState } from "react";
import { linkedinShare } from "@/lib/share/linkedin";

type Profile = { handle: string; display_name: string; headline: string | null; enabled: boolean };

// Portfólio de conquistas — owner settings. Off by default; nothing is public until enabled.
export default function JourneyPortfolioPanel() {
  const [loaded, setLoaded] = useState(false);
  const [active, setActive] = useState(0);
  const [handle, setHandle] = useState("");
  const [name, setName] = useState("");
  const [headline, setHeadline] = useState("");
  const [enabled, setEnabled] = useState(false);
  const [saved, setSaved] = useState<Profile | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    fetch("/api/portfolio", { cache: "no-store" }).then(r => (r.ok ? r.json() : null)).then(data => {
      if (!alive || !data) return;
      setActive(typeof data.activeCertificates === "number" ? data.activeCertificates : 0);
      const p = data.profile as Profile | null;
      if (p) { setSaved(p); setHandle(p.handle); setName(p.display_name); setHeadline(p.headline ?? ""); setEnabled(p.enabled); }
      setLoaded(true);
    }).catch(() => {});
    return () => { alive = false; };
  }, []);

  async function save(nextEnabled: boolean) {
    setBusy(true); setMessage(null);
    try {
      const response = await fetch("/api/portfolio", { method: "POST", headers: { "Content-Type": "application/json" }, cache: "no-store",
        body: JSON.stringify({ handle: handle.trim().toLowerCase(), displayName: name.trim(), headline: headline.trim(), enabled: nextEnabled }) });
      const data = await response.json().catch(() => null);
      if (!response.ok) throw new Error(data?.error ?? "Não foi possível salvar.");
      setEnabled(nextEnabled);
      setSaved({ handle: data.handle, display_name: name.trim(), headline: headline.trim() || null, enabled: nextEnabled });
      setMessage(nextEnabled ? "Portfólio publicado." : "Portfólio privado. Ninguém mais consegue ver.");
    } catch (error) { setMessage(error instanceof Error ? error.message : "Não foi possível salvar."); }
    finally { setBusy(false); }
  }

  if (!loaded || (active === 0 && !saved)) return null;
  const url = typeof window !== "undefined" && saved ? `${window.location.origin}/p/${saved.handle}` : "";
  return (
    <section aria-label="Portfólio de conquistas" className="mt-5 rounded-2xl border border-orange-300/30 bg-orange-400/5 p-4">
      <p className="text-sm font-semibold text-white">Portfólio de conquistas</p>
      <p className="text-xs text-violet-200">Uma página pública com todos os seus certificados ativos, para currículo e LinkedIn. Fica privada até você publicar.</p>
      <div className="mt-3 grid gap-2 text-sm sm:grid-cols-2">
        <label className="text-xs text-slate-300">Endereço<span className="mt-1 flex items-center rounded-lg border border-white/15 bg-black/30 px-2"><span className="text-slate-500">/p/</span><input value={handle} maxLength={30} onChange={e => setHandle(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ""))} placeholder="seu-nome" className="h-10 w-full bg-transparent px-1 text-white outline-none" /></span></label>
        <label className="text-xs text-slate-300">Nome exibido<input value={name} maxLength={40} onChange={e => setName(e.target.value)} placeholder="Seu nome" className="mt-1 h-10 w-full rounded-lg border border-white/15 bg-black/30 px-3 text-white" /></label>
        <label className="text-xs text-slate-300 sm:col-span-2">Frase (opcional)<input value={headline} maxLength={80} onChange={e => setHeadline(e.target.value)} placeholder="Ex.: Rumo à aprovação no concurso do TRT" className="mt-1 h-10 w-full rounded-lg border border-white/15 bg-black/30 px-3 text-white" /></label>
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        {enabled ? (
          <>
            <button type="button" disabled={busy} onClick={() => void save(true)} className="rounded-lg bg-violet-600 px-3 py-2 text-xs font-semibold disabled:opacity-50">Salvar alterações</button>
            <button type="button" disabled={!url} onClick={() => void navigator.clipboard.writeText(url).then(() => setMessage("Link copiado.")).catch(() => setMessage(url))} className="rounded-lg border border-white/20 px-3 py-2 text-xs">Copiar link</button>
            <a href={url} target="_blank" rel="noopener noreferrer" className="rounded-lg border border-white/20 px-3 py-2 text-xs">Ver página</a>
            {url && <a href={linkedinShare(url)} target="_blank" rel="noopener noreferrer" className="rounded-lg bg-[#0a66c2] px-3 py-2 text-xs font-semibold text-white">Publicar no LinkedIn</a>}
            <button type="button" disabled={busy} onClick={() => void save(false)} className="rounded-lg border border-red-400/40 px-3 py-2 text-xs text-red-200">Tornar privado</button>
          </>
        ) : (
          <button type="button" disabled={busy || !handle || !name.trim()} onClick={() => void save(true)} className="rounded-lg bg-orange-500 px-3 py-2 text-xs font-semibold text-white disabled:opacity-50">{busy ? "Publicando..." : "Publicar portfólio"}</button>
        )}
      </div>
      {message && <p role="status" className="mt-2 text-xs text-orange-100">{message}</p>}
    </section>
  );
}
