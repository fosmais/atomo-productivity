"use client";

import Link from "next/link";
import { use, useEffect, useState } from "react";

type Invite = { display_name: string; journey_title: string | null; status: "open" | "accepted_by_you" | "taken" | "ended" | "own_invite" };

// Dupla de meta (E4): accept an invitation to follow someone's verified progress.
export default function BuddyInviteClient({ params }: { params: Promise<{ token: string }> }) {
  const { token } = use(params);
  const [invite, setInvite] = useState<Invite | null>(null);
  const [state, setState] = useState<"loading" | "login" | "missing" | "ready" | "accepted">("loading");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    fetch(`/api/buddies/invite/${encodeURIComponent(token)}`, { cache: "no-store" })
      .then(async r => ({ status: r.status, data: await r.json().catch(() => null) }))
      .then(({ status, data }) => {
        if (!alive) return;
        if (status === 401) setState("login");
        else if (!data?.invite) setState("missing");
        else { setInvite(data.invite as Invite); setState(data.invite.status === "accepted_by_you" ? "accepted" : "ready"); }
      })
      .catch(() => { if (alive) setState("missing"); });
    return () => { alive = false; };
  }, [token]);

  async function accept() {
    setBusy(true); setMessage(null);
    try {
      const response = await fetch(`/api/buddies/invite/${encodeURIComponent(token)}`, { method: "POST", cache: "no-store" });
      const data = await response.json().catch(() => null);
      if (!response.ok) throw new Error(data?.error ?? "Não foi possível aceitar o convite.");
      setState("accepted");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Não foi possível aceitar o convite.");
    } finally { setBusy(false); }
  }

  const box = "mx-auto max-w-lg rounded-3xl border border-violet-400/30 bg-violet-950/40 p-8 text-center";
  return (
    <main className="min-h-screen bg-[#0C0816] px-4 py-12 text-white">
      <p className="mb-8 text-center text-lg font-extrabold tracking-[0.3em]">MYRYRA</p>
      {state === "loading" && <p className="text-center text-sm text-violet-200">Abrindo convite...</p>}
      {state === "login" && (
        <div className={box}>
          <h1 className="text-2xl font-bold">Você recebeu um convite</h1>
          <p className="mt-3 text-sm text-violet-100/85">Entre ou crie sua conta grátis na MYRYRA para acompanhar o progresso de quem te convidou.</p>
          <Link href={`/login?next=${encodeURIComponent(`/dupla/${token}`)}`} className="mt-6 inline-block rounded-xl bg-violet-600 px-6 py-3 text-sm font-semibold">Entrar para aceitar</Link>
        </div>
      )}
      {state === "missing" && (
        <div className={box}>
          <h1 className="text-2xl font-bold">Convite indisponível</h1>
          <p className="mt-3 text-sm text-violet-100/85">O link pode estar incorreto ou o convite foi encerrado.</p>
          <Link href="/" className="mt-6 inline-block rounded-xl bg-violet-600 px-6 py-3 text-sm font-semibold">Conhecer a MYRYRA</Link>
        </div>
      )}
      {state === "ready" && invite && (
        <div className={box}>
          <h1 className="text-2xl font-bold">{invite.display_name} quer você na dupla de meta</h1>
          {invite.journey_title && <p className="mt-2 text-sm text-violet-200">Jornada: “{invite.journey_title}”</p>}
          <p className="mt-4 text-sm leading-6 text-violet-100/85">Você verá apenas o progresso verificado (missões concluídas com avaliação aprovada). Nada de agenda, respostas ou detalhes das missões. Qualquer um dos dois pode encerrar quando quiser.</p>
          {invite.status === "open" ? (
            <button type="button" disabled={busy} onClick={() => void accept()} className="mt-6 rounded-xl bg-emerald-600 px-6 py-3 text-sm font-semibold disabled:opacity-50">{busy ? "Aceitando..." : "Aceitar e acompanhar"}</button>
          ) : (
            <p className="mt-6 text-sm text-amber-200">{invite.status === "own_invite" ? "Este é o seu próprio convite. Envie o link para a pessoa que vai te acompanhar." : invite.status === "taken" ? "Este convite já foi aceito por outra pessoa." : "Este convite foi encerrado."}</p>
          )}
          {message && <p role="status" className="mt-3 text-xs text-red-200">{message}</p>}
        </div>
      )}
      {state === "accepted" && (
        <div className={box}>
          <h1 className="text-2xl font-bold">Dupla formada!</h1>
          <p className="mt-3 text-sm text-violet-100/85">Você vai ver o progresso verificado na sua Jornada, em “Pessoas que eu acompanho”. Um incentivo na hora certa faz diferença.</p>
          <Link href="/journey" className="mt-6 inline-block rounded-xl bg-violet-600 px-6 py-3 text-sm font-semibold">Ir para a Jornada</Link>
        </div>
      )}
    </main>
  );
}
