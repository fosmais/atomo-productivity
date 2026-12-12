"use client";

import { useState } from "react";

type Result = { delivered: number; preview?: { title: string; body: string } | null; detail?: string | null };

/**
 * Runs the routine now and sends it to this person's devices, so they see what arrives at the scheduled
 * time. A smart routine also shows its full result here, even without notifications on this device.
 */
export default function RoutineTestButton({ id, smart = false, className = "" }: { id: string; smart?: boolean; className?: string }) {
  const [working, setWorking] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState<Result | null>(null);
  async function test() {
    setWorking(true); setError(""); setResult(null);
    const r = await fetch("/api/mika/routines/test", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id }) }).catch(() => null);
    const j = (r ? await r.json().catch(() => ({})) : {}) as Result & { error?: string };
    setWorking(false);
    if (!r?.ok) { setError(j.error ?? "Não consegui testar agora."); return; }
    if (!j.delivered && !j.preview) { setError("Ligue os avisos neste aparelho para receber as rotinas."); return; }
    setResult(j);
  }
  return (
    <span className={`inline-flex max-w-full flex-col gap-1 ${className}`}>
      <button type="button" disabled={working} onClick={() => void test()} className="min-h-10 rounded-lg border border-white/20 px-3 text-xs font-semibold hover:bg-white/5 disabled:opacity-50">
        {working ? (smart ? "A MIKA está pensando..." : "Enviando...") : smart ? "✨ Rodar agora" : "📲 Testar agora"}
      </button>
      {error && <span role="alert" className="text-[11px] text-rose-200">{error}</span>}
      {result && (
        <span role="status" className="block rounded-lg border border-white/10 bg-slate-950/70 p-2 text-xs">
          <span className="block text-[11px] text-emerald-200">{result.delivered ? "Enviado! Veja a notificação no seu celular." : "Prévia aqui. Ligue os avisos para receber no celular."}</span>
          {result.preview && <><span className="mt-1 block font-semibold text-violet-200">{result.preview.title}</span><span className="block text-slate-100">{result.preview.body}</span></>}
          {result.detail && result.detail !== result.preview?.body && <span className="mt-1 block whitespace-pre-line text-slate-300">{result.detail}</span>}
        </span>
      )}
    </span>
  );
}
