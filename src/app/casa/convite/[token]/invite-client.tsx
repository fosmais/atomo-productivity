"use client";

import Link from "next/link";
import { use, useEffect, useState } from "react";
import { T, useT } from "@/components/i18n";

type Invite = { houseName: string; invitedBy: string | null; status: "open" | "member" | "full" | "revoked" | "expired" };

// Casa compartilhada: join a house from an invite link (signed-in people only).
export default function HouseInviteClient({ params }: { params: Promise<{ token: string }> }) {
  const { token } = use(params);
  const t = useT();
  const [invite, setInvite] = useState<Invite | null>(null);
  const [state, setState] = useState<"loading" | "login" | "missing" | "ready">("loading");
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    fetch(`/api/household/invite/${encodeURIComponent(token)}`, { cache: "no-store" })
      .then(async r => ({ status: r.status, data: await r.json().catch(() => null) }))
      .then(({ status, data }) => {
        if (!alive) return;
        if (status === 401) setState("login");
        else if (!data?.invite) setState("missing");
        else { setInvite(data.invite as Invite); setState("ready"); }
      })
      .catch(() => { if (alive) setState("missing"); });
    return () => { alive = false; };
  }, [token]);

  async function join() {
    setBusy(true); setMessage(null);
    try {
      const r = await fetch(`/api/household/invite/${encodeURIComponent(token)}`, { method: "POST", cache: "no-store", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ displayName: name }) });
      const data = await r.json().catch(() => null);
      if (!r.ok) throw new Error(data?.error ?? "Não foi possível entrar na casa.");
      window.location.replace("/casa");
    } catch (e) { setMessage(e instanceof Error ? e.message : "Não foi possível entrar na casa."); setBusy(false); }
  }

  const box = "mx-auto max-w-lg rounded-3xl border border-violet-400/30 bg-violet-950/40 p-8 text-center";
  return (
    <main className="min-h-screen bg-[#0C0816] px-4 py-12 text-white">
      <p className="mb-8 text-center text-lg font-extrabold tracking-[0.3em]">MYRYRA</p>
      {state === "loading" && <p className="text-center text-sm text-violet-200"><T>{"Abrindo convite..."}</T></p>}
      {state === "login" && (
        <div className={box}>
          <h1 className="text-2xl font-bold"><T>{"Você foi chamado para uma casa"}</T></h1>
          <p className="mt-3 text-sm text-violet-100/85"><T>{"Entre ou crie sua conta grátis na MYRYRA para dividir as tarefas da casa."}</T></p>
          <Link href={`/login?next=${encodeURIComponent(`/casa/convite/${token}`)}`} className="mt-6 inline-block rounded-xl bg-violet-600 px-6 py-3 text-sm font-semibold"><T>{"Entrar para aceitar"}</T></Link>
        </div>
      )}
      {state === "missing" && (
        <div className={box}>
          <h1 className="text-2xl font-bold"><T>{"Convite indisponível"}</T></h1>
          <p className="mt-3 text-sm text-violet-100/85"><T>{"O link pode estar incorreto. Peça um novo para quem te chamou."}</T></p>
          <Link href="/" className="mt-6 inline-block rounded-xl bg-violet-600 px-6 py-3 text-sm font-semibold"><T>{"Conhecer a MYRYRA"}</T></Link>
        </div>
      )}
      {state === "ready" && invite && (
        <div className={box}>
          <h1 className="text-2xl font-bold">🏠 {invite.houseName}</h1>
          {invite.invitedBy && <p className="mt-2 text-sm text-violet-200">{t("{name} chamou você para dividir as tarefas da casa.", { name: invite.invitedBy })}</p>}
          {invite.status === "open" ? (<>
            <p className="mt-4 text-sm leading-6 text-violet-100/85"><T>{"Na casa, todos veem as tarefas, quem é responsável e quem já fez. Seus sonhos, agenda e finanças continuam só seus. Você pode sair quando quiser."}</T></p>
            <label className="mt-5 block text-left text-sm"><T>{"Como a casa vai chamar você"}</T>
              <input value={name} maxLength={40} onChange={e => setName(e.target.value)} placeholder={t("Seu nome ou apelido")} className="mt-1 min-h-11 w-full rounded-xl border border-white/15 bg-white/[0.06] px-3 text-white" /></label>
            <button type="button" disabled={busy || !name.trim()} onClick={() => void join()} className="mt-5 w-full rounded-xl bg-emerald-600 px-6 py-3 text-sm font-semibold disabled:opacity-50"><T>{busy ? "Entrando..." : "Entrar na casa"}</T></button>
          </>) : invite.status === "member" ? (
            <Link href="/casa" className="mt-6 inline-block rounded-xl bg-violet-600 px-6 py-3 text-sm font-semibold"><T>{"Você já está nesta casa: abrir"}</T></Link>
          ) : (
            <p className="mt-6 text-sm text-amber-200"><T>{invite.status === "expired" ? "Este convite venceu (vale 7 dias). Peça um novo link." : invite.status === "full" ? "A casa já tem 8 pessoas, que é o máximo." : "Este link foi desativado. Peça um novo para quem chamou você."}</T></p>
          )}
          {message && <p role="alert" className="mt-3 text-sm text-rose-200">{t(message)}</p>}
        </div>
      )}
    </main>
  );
}
