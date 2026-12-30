"use client";

import Link from "next/link";
import { useState } from "react";
import { T, useLocale, useT } from "@/components/i18n";
import type { StepAction } from "@/lib/steps/rules";

export type Step = { id: string; title: string; startsAt: string; status: "pending" | "done" };

/** One marked thing: "Já fiz", "Em 1 hora", "Amanhã". Used in the reminder page (with its token) and at the top of Você. */
export default function StepCard({ step: first, token = null, page = false }: { step: Step; token?: string | null; page?: boolean }) {
  const t = useT(), locale = useLocale();
  const [step, setStep] = useState(first);
  const [moved, setMoved] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const when = (iso: string) => new Date(iso).toLocaleString(locale, { weekday: "long", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "America/Sao_Paulo" });

  async function act(action: StepAction) {
    setBusy(true); setError("");
    const res = await fetch(`/api/steps/${step.id}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action, ...(token ? { t: token } : {}) }) }).catch(() => null);
    const j = await res?.json().catch(() => null) as (Omit<Step, "id"> & { error?: string }) | null;
    setBusy(false);
    if (!res?.ok || !j) { setError(t(j?.error ?? "Não foi possível salvar agora.")); return; }
    setStep({ id: step.id, title: j.title, startsAt: j.startsAt, status: j.status });
    setMoved(action === "hour" || action === "tomorrow");
  }

  const H = page ? "h1" : "h2";
  const big = page ? "text-4xl" : "text-xl";
  const box = page ? "flex flex-col gap-6" : "flex flex-col gap-3 rounded-2xl border border-violet-400/40 bg-violet-500/[0.12] p-4";
  if (step.status === "done") return (
    <section aria-live="polite" className={box}>
      <div><H className={`${big} font-bold leading-tight tracking-tight`}><T>{"Menos uma."}</T></H><p className="mt-1 break-words text-slate-300">✓ {step.title}</p></div>
      <Link href="/hoje?novo=1" className="flex min-h-14 items-center justify-center rounded-2xl bg-violet-600 px-4 text-[17px] font-semibold text-white hover:bg-violet-500"><T>{"Escolher a próxima"}</T></Link>
      <button type="button" disabled={busy} onClick={() => void act("undo")} className="min-h-11 self-center px-4 text-violet-200 underline disabled:opacity-60"><T>{"Desfazer"}</T></button>
      {error && <p role="alert" className="text-sm text-rose-200">{error}</p>}
    </section>
  );
  return (
    <section aria-live="polite" className={box}>
      <div>
        <p className="font-semibold text-violet-200 first-letter:uppercase">{moved ? t("Combinado. Te lembro {when}.", { when: when(step.startsAt) }) : when(step.startsAt)}</p>
        <H className={`${big} mt-1 break-words font-bold leading-tight tracking-tight`}>{step.title}</H>
      </div>
      <div className="flex flex-col gap-2.5">
        <button type="button" disabled={busy} onClick={() => void act("done")} className="min-h-14 rounded-2xl bg-emerald-400 px-4 text-lg font-bold text-emerald-950 hover:bg-emerald-300 disabled:opacity-60"><T>{"Já fiz"}</T></button>
        {!moved && <div className="grid grid-cols-2 gap-2.5">
          {([["hour", "Em 1 hora"], ["tomorrow", "Amanhã"]] as const).map(([a, l]) => <button key={a} type="button" disabled={busy} onClick={() => void act(a)} className="min-h-12 rounded-2xl border border-slate-400 px-3 font-semibold hover:bg-white/10 disabled:opacity-60">{t(l)}</button>)}
        </div>}
      </div>
      {error && <p role="alert" className="text-sm text-rose-200">{error}</p>}
    </section>
  );
}
