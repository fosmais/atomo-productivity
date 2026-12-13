"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";

type Archived = { id: string; title: string; updated_at: string };

/** Lixeira: journeys the person removed stay here (history and MYRAs kept) and can be restored. */
export default function JourneyTrash() {
  const [items, setItems] = useState<Archived[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const [message, setMessage] = useState("");

  async function load() {
    const { data } = await createClient().from("myryra_journeys").select("id,title,updated_at").eq("status", "archived").order("updated_at", { ascending: false }).limit(30);
    setItems((data ?? []) as Archived[]);
  }
  useEffect(() => {
    let alive = true;
    void (async () => { if (alive) await load(); })();
    const refresh = () => void load();
    window.addEventListener("myryra:journeys-changed", refresh);
    return () => { alive = false; window.removeEventListener("myryra:journeys-changed", refresh); };
  }, []);

  async function restore(j: Archived) {
    setBusy(j.id); setMessage("");
    const r = await fetch(`/api/journeys/${encodeURIComponent(j.id)}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ restore: true }) }).catch(() => null);
    const out = r ? await r.json().catch(() => ({})) as { message?: string; error?: string } : {};
    setBusy(null);
    if (!r?.ok) { setMessage(out.error ?? "Não foi possível restaurar agora."); return; }
    setMessage(`“${j.title}” voltou como pausada. Abra a jornada e toque em Retomar quando quiser.`);
    window.dispatchEvent(new Event("myryra:journeys-changed"));
    await load();
  }

  if (!items.length && !message) return null;
  return (
    <details className="rounded-2xl border border-white/10 bg-white/[0.03] p-4 text-sm">
      <summary className="cursor-pointer font-semibold text-slate-200">🗑️ Lixeira de jornadas ({items.length})</summary>
      <p className="mt-2 text-xs text-slate-400">Jornadas que você excluiu ficam guardadas aqui com o histórico, as provas e as MYRAs. Restaure quando quiser.</p>
      {message && <p role="status" className="mt-2 text-xs text-emerald-200">{message}</p>}
      <ul className="mt-3 space-y-2">
        {items.map(j => (
          <li key={j.id} className="flex items-center justify-between gap-3 rounded-xl border border-white/10 p-3">
            <span className="min-w-0"><span className="block truncate font-medium">{j.title}</span><span className="text-[11px] text-slate-400">Excluída em {new Date(j.updated_at).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" })}</span></span>
            <button type="button" disabled={busy === j.id} onClick={() => void restore(j)} className="min-h-10 shrink-0 rounded-lg border border-violet-400/50 px-3 text-xs font-semibold text-violet-100 hover:bg-violet-500/10 disabled:opacity-50">{busy === j.id ? "Restaurando..." : "Restaurar"}</button>
          </li>
        ))}
      </ul>
    </details>
  );
}
