"use client";

import { useEffect, useState } from "react";
import { linkedinAddCertificate, linkedinShare } from "@/lib/share/linkedin";

type Certificate = {
  public_token: string;
  display_name?: string | null;
  journey_title?: string | null;
  verified_missions: number;
  completed_missions: number;
  total_missions: number;
  issued_at: string;
};

// Certificado de Progresso verificável: opt-in, the owner chooses what is shown,
// can refresh it after new verified missions and revoke it at any time.
export default function JourneyCertificatePanel({ journeyId }: { journeyId: string }) {
  const endpoint = `/api/journeys/${encodeURIComponent(journeyId)}/certificate`;
  const [certificate, setCertificate] = useState<Certificate | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [showName, setShowName] = useState(false);
  const [name, setName] = useState("");
  const [showTitle, setShowTitle] = useState(true);
  const [busy, setBusy] = useState<"issue" | "revoke" | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    fetch(endpoint, { cache: "no-store" })
      .then(r => (r.ok ? r.json() : null))
      .then(data => { if (alive) { setCertificate(data?.certificate ?? null); setLoaded(true); } })
      .catch(() => { if (alive) setLoaded(true); });
    return () => { alive = false; };
  }, [endpoint]);

  const link = certificate && typeof window !== "undefined" ? `${window.location.origin}/c/${certificate.public_token}` : "";

  async function issue() {
    setBusy("issue"); setMessage(null);
    try {
      const response = await fetch(endpoint, {
        method: "POST", headers: { "Content-Type": "application/json" }, cache: "no-store",
        body: JSON.stringify({ displayName: showName && name.trim() ? name.trim() : null, showTitle }),
      });
      const data = await response.json().catch(() => null);
      if (!response.ok || !data?.certificate) throw new Error(data?.error ?? "Não foi possível gerar o certificado.");
      setCertificate(data.certificate as Certificate);
      setMessage(certificate ? "Certificado atualizado. O link anterior deixou de funcionar." : "Certificado gerado. Compartilhe o link quando quiser.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Não foi possível gerar o certificado.");
    } finally { setBusy(null); }
  }

  async function revoke() {
    setBusy("revoke"); setMessage(null);
    try {
      const response = await fetch(endpoint, { method: "DELETE", cache: "no-store" });
      if (!response.ok) throw new Error("Não foi possível revogar o certificado.");
      setCertificate(null);
      setMessage("Certificado revogado. O link não mostra mais nenhuma informação.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Não foi possível revogar o certificado.");
    } finally { setBusy(null); }
  }

  async function copy() {
    try { await navigator.clipboard.writeText(link); setMessage("Link copiado."); }
    catch { setMessage("Copie o link manualmente."); }
  }

  if (!loaded) return null;

  return (
    <section aria-label="Certificado de Progresso" className="mt-5 rounded-2xl border border-amber-300/30 bg-amber-950/10 p-4">
      <p className="text-sm font-semibold text-amber-100">Certificado de Progresso verificável</p>
      <p className="text-xs text-violet-200">Só contam missões concluídas com avaliação aprovada. O certificado é público apenas se você gerar o link e pode ser revogado a qualquer momento.</p>

      {certificate ? (
        <div className="mt-3 space-y-2">
          <p className="text-xs text-slate-200">{certificate.verified_missions} {certificate.verified_missions === 1 ? "missão verificada" : "missões verificadas"} · emitido em {new Date(certificate.issued_at).toLocaleDateString("pt-BR")}</p>
          <div className="flex flex-wrap items-center gap-2">
            <a href={linkedinAddCertificate({ journeyTitle: certificate.journey_title ?? "Minha jornada", issuedAt: certificate.issued_at, url: link, token: certificate.public_token })} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-10 items-center rounded-lg bg-[#0a66c2] px-3 text-xs font-semibold text-white">in Adicionar ao LinkedIn</a>
            <a href={link} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-10 items-center rounded-lg border border-white/20 px-3 text-xs text-white">Ver certificado</a>
          </div>
          <details className="group rounded-lg border border-white/10 px-3 py-2 text-xs">
            <summary className="cursor-pointer list-none text-slate-300">Compartilhar e gerenciar <span aria-hidden="true" className="inline-block transition group-open:rotate-180">⌄</span></summary>
            <div className="mt-2 flex flex-wrap gap-2">
              <button type="button" onClick={() => void copy()} className="rounded-lg border border-white/20 px-3 py-2 text-xs text-white">Copiar link</button>
              <a href={linkedinShare(link)} target="_blank" rel="noopener noreferrer" className="rounded-lg border border-white/20 px-3 py-2 text-xs text-white">Publicar no LinkedIn</a>
              <a href={`https://wa.me/?text=${encodeURIComponent("Meu progresso verificado na MYRYRA: " + link)}`} target="_blank" rel="noopener noreferrer" className="rounded-lg border border-white/20 px-3 py-2 text-xs text-white">WhatsApp</a>
              <button type="button" disabled={!!busy} onClick={() => void issue()} className="rounded-lg bg-violet-600 px-3 py-2 text-xs font-semibold text-white disabled:opacity-50">{busy === "issue" ? "Atualizando..." : "Atualizar com meu progresso atual"}</button>
              <button type="button" disabled={!!busy} onClick={() => void revoke()} className="rounded-lg border border-red-400/40 px-3 py-2 text-xs text-red-200 disabled:opacity-50">{busy === "revoke" ? "Revogando..." : "Revogar"}</button>
            </div>
          </details>
        </div>
      ) : (
        <div className="mt-3 space-y-2 text-xs text-slate-200">
          <label className="flex items-center gap-2"><input type="checkbox" checked={showTitle} onChange={e => setShowTitle(e.target.checked)} /> Mostrar o título da jornada</label>
          <label className="flex items-center gap-2"><input type="checkbox" checked={showName} onChange={e => setShowName(e.target.checked)} /> Mostrar meu primeiro nome</label>
          {showName && (
            <input aria-label="Primeiro nome exibido" value={name} maxLength={40} onChange={e => setName(e.target.value)} placeholder="Ex.: Ana"
              className="w-full max-w-xs rounded-lg border border-white/20 bg-black/30 px-3 py-2 text-sm text-white" />
          )}
          <button type="button" disabled={!!busy || (showName && !name.trim())} onClick={() => void issue()} className="rounded-lg bg-amber-500 px-4 py-2 text-xs font-semibold text-black disabled:opacity-50">{busy === "issue" ? "Gerando..." : "Gerar certificado"}</button>
        </div>
      )}
      {message && <p role="status" className="mt-2 text-xs text-violet-100">{message}</p>}
    </section>
  );
}
