"use client";

import Link from "next/link";
import { useEffect } from "react";

/** Friendly page when something breaks while rendering; the error is reported (scrubbed) for us to fix. */
export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    const body = JSON.stringify({ kind: "render", page: location.pathname, message: `${error.message}${error.digest ? ` (${error.digest})` : ""}` });
    void fetch("/api/telemetry/client-error", { method: "POST", body, keepalive: true }).catch(() => undefined);
  }, [error]);
  return (
    <main className="grid min-h-dvh place-items-center bg-[#070b1a] px-5 text-center text-white">
      <div className="max-w-sm">
        <p className="text-4xl" aria-hidden="true">🛠️</p>
        <h1 className="mt-3 text-xl font-bold">Algo deu errado por aqui</h1>
        <p className="mt-2 text-sm text-slate-300">A MIKA já avisou a equipe. Tente de novo; seus dados estão seguros.</p>
        <div className="mt-5 flex justify-center gap-2">
          <button type="button" onClick={reset} className="min-h-11 rounded-xl bg-violet-500 px-4 text-sm font-semibold">Tentar de novo</button>
          <Link href="/hoje" className="inline-flex min-h-11 items-center rounded-xl border border-white/15 px-4 text-sm">Ir para o início</Link>
        </div>
      </div>
    </main>
  );
}
