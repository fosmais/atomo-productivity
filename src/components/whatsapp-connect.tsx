"use client";

import { useEffect, useState } from "react";

type Status = { available: boolean; linked: boolean; phone: string | null };

/** Connect MIKA on WhatsApp: a one-time code the person sends from their own WhatsApp. */
export default function WhatsAppConnect() {
  const [status, setStatus] = useState<Status | null>(null);
  const [code, setCode] = useState<{ code: string; url: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    let alive = true;
    fetch("/api/whatsapp/link", { cache: "no-store" }).then(r => r.ok ? r.json() : null).then(j => { if (alive && j) setStatus(j); }).catch(() => undefined);
    return () => { alive = false; };
  }, []);
  if (!status?.available) return null;

  async function start() {
    setBusy(true); setError("");
    const res = await fetch("/api/whatsapp/link", { method: "POST" }).catch(() => null);
    const json = res ? await res.json().catch(() => null) : null;
    if (res?.ok && json?.code) { setCode(json); window.open(json.url, "_blank", "noopener,noreferrer"); }
    else setError(json?.error ?? "Não foi possível gerar o código agora.");
    setBusy(false);
  }
  async function disconnect() {
    setBusy(true);
    await fetch("/api/whatsapp/link", { method: "DELETE" }).catch(() => null);
    setStatus({ ...status!, linked: false, phone: null }); setCode(null); setBusy(false);
  }

  return (
    <section id="whatsapp" aria-labelledby="wa-title" className="scroll-mt-24 rounded-2xl border border-emerald-300/30 bg-emerald-500/[0.07] p-4">
      <h2 id="wa-title" className="font-semibold">💬 MIKA no WhatsApp</h2>
      {status.linked ? (
        <>
          <p className="mt-1 text-sm text-emerald-50/90">Conectado ao número {status.phone}. Escreva <strong>hoje</strong>, <strong>anotar ...</strong> ou <strong>me lembre às 15h de ligar</strong>.</p>
          <button type="button" disabled={busy} onClick={() => void disconnect()} className="mt-3 min-h-10 rounded-xl border border-white/15 px-3 text-xs font-semibold hover:bg-white/10 disabled:opacity-50">Desconectar</button>
        </>
      ) : (
        <>
          <p className="mt-1 text-sm text-emerald-50/90">Converse com a MIKA pelo WhatsApp: veja seu dia, anote tarefas e peça ajuda sem abrir o app.</p>
          {code ? (
            <p className="mt-3 text-sm">Envie <strong className="tracking-widest">MIKA {code.code}</strong> pelo WhatsApp (vale 15 min). <a href={code.url} target="_blank" rel="noopener noreferrer" className="font-semibold text-emerald-200 underline">Abrir o WhatsApp</a></p>
          ) : (
            <button type="button" disabled={busy} onClick={() => void start()} className="mt-3 min-h-11 rounded-xl bg-emerald-500 px-4 text-sm font-semibold text-emerald-950 hover:bg-emerald-400 disabled:opacity-50">{busy ? "Gerando..." : "Conectar WhatsApp"}</button>
          )}
          {error && <p role="alert" className="mt-2 text-xs text-rose-200">{error}</p>}
        </>
      )}
    </section>
  );
}
