"use client";

import { useState } from "react";

/** Owner-only: one click tells Telegram where MYRYRA's webhook is (after the bot keys are in Vercel). */
export default function TelegramSetup() {
  const [state, setState] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  async function check() {
    setBusy(true);
    const res = await fetch("/api/telegram/setup", { cache: "no-store" }).catch(() => null);
    const j = res ? await res.json().catch(() => null) : null;
    if (!res?.ok || !j) setState({ ok: false, text: "Não consegui consultar agora." });
    else {
      const c = j.checks ?? {};
      const bad = [!c.token && "token", !c.secret && "senha do webhook (só letras e números, 32+)", !c.username && "username"].filter(Boolean);
      const w = j.webhook;
      setState({ ok: bad.length === 0 && Boolean(w?.url) && !w?.lastError,
        text: bad.length ? `Revise na Vercel: ${bad.join(", ")}.` : !w?.url ? "O webhook ainda não está ligado. Clique em Ligar o Telegram." : w.lastError ? `Telegram diz: ${w.lastError} (${w.pending} mensagens esperando)` : `Tudo certo: webhook ligado, ${w.pending} mensagens esperando.` });
    }
    setBusy(false);
  }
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
      <button type="button" disabled={busy} onClick={() => void run()} className="mt-3 min-h-10 rounded-xl bg-sky-500 px-4 font-semibold text-sky-950 disabled:opacity-50">{busy ? "Aguarde..." : "Ligar o Telegram"}</button>
      <button type="button" disabled={busy} onClick={() => void check()} className="ml-2 mt-3 min-h-10 rounded-xl border border-white/15 px-4 disabled:opacity-50">Ver status</button>
      {state && <p role="status" className={`mt-2 ${state.ok ? "text-emerald-200" : "text-rose-200"}`}>{state.text}</p>}
    </section>
  );
}
