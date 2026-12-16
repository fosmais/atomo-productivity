"use client";

import { useState } from "react";

/** Owner-only: one click tells Telegram where MYRYRA's webhook is (after the bot keys are in Vercel). */
export default function TelegramSetup() {
  const [state, setState] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  async function run() {
    setBusy(true);
    const res = await fetch("/api/telegram/setup", { method: "POST" }).catch(() => null);
    const json = res ? await res.json().catch(() => null) : null;
    setState(res?.ok ? { ok: true, text: "Pronto: o Telegram já entrega as mensagens para a MIKA." } : { ok: false, text: json?.error ?? json?.description ?? "Não foi possível ligar agora." });
    setBusy(false);
  }
  return (
    <section className="rounded-2xl border border-sky-300/30 bg-sky-500/[0.07] p-4 text-sm">
      <h2 className="font-semibold">✈️ MIKA no Telegram</h2>
      <p className="mt-1 text-slate-300">Depois de colocar as chaves do bot na Vercel e publicar, ligue o webhook aqui uma vez.</p>
      <button type="button" disabled={busy} onClick={() => void run()} className="mt-3 min-h-10 rounded-xl bg-sky-500 px-4 font-semibold text-sky-950 disabled:opacity-50">{busy ? "Ligando..." : "Ligar o Telegram"}</button>
      {state && <p role="status" className={`mt-2 ${state.ok ? "text-emerald-200" : "text-rose-200"}`}>{state.text}</p>}
    </section>
  );
}
