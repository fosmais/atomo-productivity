"use client";

import { useState } from "react";

/** Sends the routine to this person's devices now, so they see what arrives at the scheduled time. */
export default function RoutineTestButton({ id, className = "" }: { id: string; className?: string }) {
  const [state, setState] = useState<"" | "working" | "sent" | string>("");
  async function test() {
    setState("working");
    const r = await fetch("/api/mika/routines/test", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id }) }).catch(() => null);
    const j = r ? await r.json().catch(() => ({})) : {};
    setState(r?.ok && (j as { delivered?: number }).delivered ? "sent" : ((j as { error?: string }).error ?? "Não consegui enviar o teste agora."));
  }
  return (
    <span className={`inline-flex flex-col gap-1 ${className}`}>
      <button type="button" disabled={state === "working"} onClick={() => void test()} className="min-h-10 rounded-lg border border-white/20 px-3 text-xs font-semibold hover:bg-white/5 disabled:opacity-50">
        {state === "working" ? "Enviando..." : "📲 Testar agora"}
      </button>
      {state === "sent" && <span role="status" className="text-[11px] text-emerald-200">Enviado! Veja a notificação no seu celular.</span>}
      {state && state !== "sent" && state !== "working" && <span role="alert" className="text-[11px] text-rose-200">{state}</span>}
    </span>
  );
}
