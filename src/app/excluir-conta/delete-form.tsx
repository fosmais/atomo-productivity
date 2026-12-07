"use client";

import Link from "next/link";
import { useState } from "react";

export default function DeleteForm() {
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [reauth, setReauth] = useState(false);
  const [done, setDone] = useState(false);
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setError(""); setReauth(false);
    try {
      const res = await fetch("/api/me/delete-account", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ confirm: text.trim() }) });
      const j = await res.json().catch(() => ({}));
      if (res.ok) { setDone(true); return; }
      setError(j.error || "Não foi possível excluir agora.");
      if (j.code === "REAUTH_REQUIRED") setReauth(true);
    } catch { setError("Não foi possível excluir agora."); } finally { setBusy(false); }
  }
  if (done) return <div role="status" className="rounded-2xl border border-emerald-400/40 bg-emerald-500/10 p-5"><h2 className="font-semibold">Sua conta foi excluída.</h2><p className="mt-1 text-sm text-slate-300">Todos os seus dados foram apagados. Obrigado por ter usado a MYRYRA.</p><Link href="/" className="mt-3 inline-block text-sm text-violet-200 underline">Voltar ao início</Link></div>;
  return (
    <form onSubmit={submit} className="space-y-3 rounded-2xl border border-rose-400/40 bg-rose-500/[0.06] p-5">
      <h2 className="font-semibold text-rose-100">Excluir minha conta agora</h2>
      <p className="text-sm text-slate-300">Esta ação é <strong>definitiva</strong> e não pode ser desfeita. Para confirmar, digite <strong>EXCLUIR</strong>.</p>
      <input value={text} onChange={e => setText(e.target.value)} aria-label="Digite EXCLUIR para confirmar" autoComplete="off" className="w-full rounded-xl border border-white/15 bg-slate-950 p-3 text-sm text-white" placeholder="EXCLUIR" />
      <button type="submit" disabled={busy || text.trim() !== "EXCLUIR"} className="min-h-11 rounded-xl bg-rose-600 px-5 text-sm font-semibold text-white hover:bg-rose-500 disabled:opacity-40">{busy ? "Excluindo..." : "Excluir minha conta e meus dados"}</button>
      {error && <p role="alert" className="text-sm text-rose-200">{error}</p>}
      {reauth && <Link href="/login?next=%2Fexcluir-conta" className="inline-block text-sm text-violet-200 underline">Entrar novamente</Link>}
    </form>
  );
}
