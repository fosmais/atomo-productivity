"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { brl, ddmm, whenPt } from "@/lib/deals/rules";
import { countDealStep } from "@/lib/deals/count";
import { keepDealDraft, peekDealDraft, type DealDraft } from "@/lib/deals/draft";
import { NewDeal, main, soft } from "./deals-app";

/** Tá combinado for who hasn't signed in: write it first, the free account is asked only to send it. */
export default function OpenCombinado() {
  const [draft, setDraft] = useState<DealDraft | null>(null);
  const [ready, setReady] = useState(false);
  useEffect(() => { countDealStep("open"); }, []);
  useEffect(() => { queueMicrotask(() => { const d = peekDealDraft(); if (d) { setDraft(d); setReady(true); } }); }, []);
  return (
    <main className="min-h-dvh bg-[#070b1a] px-4 pb-24 text-white">
      <div className="mx-auto max-w-lg">
        <header className="flex items-center justify-between py-4">
          <Link href="/" className="text-lg font-extrabold tracking-[0.3em]">MYRYRA</Link>
          <Link href="/login?next=%2Fcombinado" className="flex min-h-11 items-center rounded-full border border-white/25 px-4 text-sm font-semibold">Entrar</Link>
        </header>
        {ready && draft ? (
          <section className="rounded-2xl border border-emerald-300/40 bg-emerald-500/[0.08] p-4">
            <h1 className="text-2xl font-extrabold leading-tight">Pronto! Só falta enviar.</h1>
            <div className="mt-4 rounded-xl bg-white/[0.06] p-3">
              <p className="font-bold">{draft.title}</p>
              <ul className="mt-1 text-sm text-slate-200">{draft.options.map(o => <li key={o}>{whenPt(new Date(o).toISOString())}</li>)}</ul>
              <p className="mt-1 text-sm text-slate-300">{[draft.place, draft.costCents ? `${brl(draft.costCents)} por pessoa` : null, `mínimo ${draft.minPeople}`, `até ${ddmm(draft.replyBy)}`].filter(Boolean).join(" · ")}</p>
            </div>
            <p className="mt-4 text-sm text-slate-200">Crie sua conta grátis para receber o link do grupo e ver quem respondeu. Seus amigos não precisam de conta.</p>
            <Link href="/login?mode=signup&next=%2Fcombinado" className={main + " mt-3"}>Criar conta grátis e enviar</Link>
            <Link href="/login?next=%2Fcombinado" className={soft + " mt-2"}>Já tenho conta</Link>
            <button type="button" onClick={() => setReady(false)} className="mt-2 min-h-11 w-full text-sm text-slate-300 underline">Mudar alguma coisa</button>
          </section>
        ) : (
          <>
            <h1 className="mt-2 text-3xl font-extrabold leading-tight">O “vamos marcar” <span className="text-emerald-300">que acontece.</span></h1>
            <p className="mb-4 mt-2 text-slate-200">Escolha as datas e mande um link no grupo. Cada um diz quando pode, sem criar conta, e a MYRYRA acha a melhor data. Grátis.</p>
            <NewDeal key={draft?.savedAt ?? "new"} firstName="" initial={draft} busy={false} submitLabel="Continuar" onCreate={v => { const d = { ...v, savedAt: Date.now() }; keepDealDraft(d); countDealStep("draft"); setDraft(d); setReady(true); window.scrollTo({ top: 0 }); }} />
            <p className="mt-3 text-center text-xs text-slate-400">🔒 Isto fica só no seu celular até você criar a conta. <Link href="/privacidade" className="underline">Privacidade</Link></p>
          </>
        )}
      </div>
    </main>
  );
}
