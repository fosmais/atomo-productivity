"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { T, useT } from "@/components/i18n";
import { homeHouse, type HouseSummary } from "@/lib/household/home";

const HIDE_KEY = "myryra_together_hidden";

/** Você: what the house needs today, or an invitation to do things together. Nothing shows while loading or on failure. */
export default function TogetherCard() {
  const t = useT();
  const [view, setView] = useState<{ house: HouseSummary | null; hidden: boolean } | null>(null);
  useEffect(() => {
    let alive = true;
    const load = () => fetch("/api/household", { cache: "no-store" }).then(r => r.ok ? r.json() : null).then(d => {
      if (!alive || !d) return;
      let hidden = false;
      try { hidden = localStorage.getItem(HIDE_KEY) === "1"; } catch { /* storage unavailable */ }
      setView({ house: homeHouse(d), hidden });
    }).catch(() => undefined);
    void load();
    const again = () => { if (document.visibilityState === "visible") void load(); };
    document.addEventListener("visibilitychange", again);
    return () => { alive = false; document.removeEventListener("visibilitychange", again); };
  }, []);
  if (!view) return null;
  const { house } = view;

  if (house) return (
    <section aria-labelledby="home-house" className="rounded-2xl border border-emerald-300/30 bg-emerald-500/[0.06] p-4">
      <div className="flex items-baseline justify-between gap-2">
        <h2 id="home-house" className="min-w-0 truncate font-bold">🏠 {house.name}</h2>
        <Link href="/casa" className="shrink-0 text-xs font-semibold text-emerald-200"><T>{"Abrir a casa →"}</T></Link>
      </div>
      {house.tasks.length ? (
        <ul className="mt-2 space-y-1">
          {house.tasks.map(task => (
            <li key={task.id}><Link href="/casa" className="flex min-h-11 items-center justify-between gap-3 text-sm">
              <span className="min-w-0 truncate text-white">{task.title}</span>
              <span className="shrink-0 text-xs text-slate-300">{[
                task.total ? t("{done} de {total} itens", { done: task.done, total: task.total }) : "",
                task.late ? t("Atrasada") : task.today ? t("Hoje") : "",
                task.mine ? t("Você") : task.assignee ?? t("Sem responsável"),
              ].filter(Boolean).join(" · ")}</span>
            </Link></li>
          ))}
        </ul>
      ) : <p className="mt-1 text-sm text-slate-300"><T>{"Nada aberto na casa agora. Que tal anotar a lista de compras?"}</T></p>}
      {house.more > 0 && <p className="mt-1 text-xs text-slate-400">{t(house.more === 1 ? "e mais {n} tarefa" : "e mais {n} tarefas", { n: house.more })}</p>}
      {house.alone && <Link href="/casa#casa-pessoas" className="mt-3 flex min-h-11 items-center justify-center rounded-xl border border-emerald-300/40 px-4 text-sm font-semibold text-emerald-100"><T>{"Chamar quem mora com você"}</T></Link>}
    </section>
  );

  if (view.hidden) return null;
  return (
    <section aria-labelledby="home-together" className="rounded-2xl border border-emerald-300/30 bg-emerald-500/[0.06] p-4">
      <h2 id="home-together" className="font-bold"><T>{"Faça junto com quem você ama"}</T></h2>
      <p className="mt-1 text-sm text-slate-300"><T>{"Divida as compras e as tarefas da casa, ou chame alguém para dar o primeiro passo com você."}</T></p>
      <div className="mt-3 grid grid-cols-2 gap-2">
        <Link href="/casa" className="flex min-h-12 items-center justify-center rounded-xl bg-emerald-500 px-2 text-center text-sm font-semibold text-emerald-950">🏠 <T>{"Dividir a casa"}</T></Link>
        <Link href="/juntos" className="flex min-h-12 items-center justify-center rounded-xl border border-emerald-300/40 px-2 text-center text-sm font-semibold text-emerald-100">💜 <T>{"Chamar alguém"}</T></Link>
      </div>
      <button type="button" onClick={() => { try { localStorage.setItem(HIDE_KEY, "1"); } catch { /* storage unavailable */ } setView({ ...view, hidden: true }); }} className="mt-2 min-h-9 text-xs text-slate-400 underline"><T>{"Esconder"}</T></button>
    </section>
  );
}
