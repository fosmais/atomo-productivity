"use client";

import { useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { parseCents, brl } from "@/lib/money/parse-cents";

/** One-step "cofrinho" right after a money dream becomes a journey (primeiro minuto). */
export default function QuickPiggy({ title, emoji = "🐷" }: { title: string; emoji?: string }) {
  const [amount, setAmount] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<number | null>(null);
  const [error, setError] = useState("");

  async function create() {
    const cents = parseCents(amount);
    if (!cents) { setError("Quanto custa esse sonho? Ex.: 40.000"); return; }
    setBusy(true); setError("");
    try {
      const client = createClient();
      const { data: auth } = await client.auth.getUser();
      if (!auth.user) throw new Error("Entre novamente para salvar.");
      const { error: e } = await client.from("myryra_finance_goals").insert({ user_id: auth.user.id, title: title.slice(0, 100), target_cents: cents, priority: "important" });
      if (e) throw new Error("Não foi possível criar o cofrinho agora.");
      setDone(cents);
      window.dispatchEvent(new Event("myryra:finance-updated"));
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Não foi possível criar o cofrinho agora."); }
    finally { setBusy(false); }
  }

  if (done !== null) return <p role="status" className="mt-3 rounded-xl bg-fuchsia-500/15 p-3 text-sm text-fuchsia-50">{emoji} Cofrinho criado: {brl(done)}. Você acompanha na tela Você.</p>;
  return (
    <div className="mt-3 rounded-xl border border-fuchsia-300/30 bg-fuchsia-500/[0.07] p-3">
      <p className="text-sm font-semibold">{emoji} Quer um cofrinho para esse sonho?</p>
      <p className="text-xs text-slate-300">A MIKA mostra quanto falta e quanto guardar por mês. Você só anota; nada é cobrado.</p>
      <div className="mt-2 flex gap-2">
        <input value={amount} onChange={e => setAmount(e.target.value)} inputMode="decimal" placeholder="Quanto custa? Ex.: 40.000" aria-label="Valor do sonho" className="h-10 min-w-0 flex-1 rounded-lg border border-white/15 bg-white/[0.05] px-3 text-sm" />
        <button type="button" disabled={busy} onClick={() => void create()} className="h-10 rounded-lg bg-fuchsia-600 px-3 text-sm font-semibold disabled:opacity-50">{busy ? "..." : "Criar"}</button>
      </div>
      {error && <p role="alert" className="mt-1 text-xs text-rose-200">{error}</p>}
    </div>
  );
}
