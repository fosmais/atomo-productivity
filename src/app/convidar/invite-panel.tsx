"use client";

import { useEffect, useState } from "react";

type Data = { code: string; invited: number; qualified: number; rewarded: number };

export default function InvitePanel() {
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    let alive = true;
    fetch("/api/referral", { cache: "no-store" }).then(async r => {
      const j = await r.json();
      if (!alive) return;
      if (!r.ok) setError(j.error || "Convites indisponíveis agora."); else setData(j);
    }).catch(() => { if (alive) setError("Convites indisponíveis agora."); });
    return () => { alive = false; };
  }, []);
  if (error) return <p role="alert" className="rounded-xl bg-rose-500/10 p-4 text-sm text-rose-100">{error}</p>;
  if (!data) return <p className="text-sm text-slate-400">Carregando seu convite...</p>;
  const link = `https://www.myryra.com/login?mode=signup&ref=${data.code}`;
  const message = `Estou usando a MYRYRA: a MIKA transforma sonho em plano e o plano em agenda. Crie sua conta pelo meu convite: ${link}`;
  async function copy() {
    try { await navigator.clipboard.writeText(link); setCopied(true); } catch { setCopied(false); }
  }
  return (
    <div className="grid gap-4 lg:grid-cols-[1.4fr_1fr] lg:items-stretch">
      <div className="rounded-2xl border border-violet-400/30 bg-violet-500/10 p-4">
        <p className="text-xs uppercase tracking-[.2em] text-violet-200">Seu link de convite</p>
        <p className="mt-2 break-all font-mono text-sm">{link}</p>
        <div className="mt-3 flex flex-wrap gap-2">
          <button type="button" onClick={() => void copy()} className="min-h-11 rounded-xl bg-violet-600 px-4 text-sm font-semibold hover:bg-violet-500">{copied ? "Copiado ✓" : "Copiar link"}</button>
          <a href={`https://wa.me/?text=${encodeURIComponent(message)}`} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center rounded-xl border border-emerald-400/50 px-4 text-sm font-semibold text-emerald-100 hover:bg-emerald-500/10">Enviar no WhatsApp</a>
        </div>
      </div>
      <div className="grid grid-cols-3 gap-2 text-center lg:content-center">
        {[["Convidados", data.invited], ["Assinaram", data.qualified], ["Meses Pro ganhos", data.rewarded]].map(([label, n]) => (
          <div key={String(label)} className="rounded-xl bg-white/[0.05] p-3"><strong className="block text-2xl">{n}</strong><span className="text-xs text-slate-300">{label}</span></div>
        ))}
      </div>
    </div>
  );
}
