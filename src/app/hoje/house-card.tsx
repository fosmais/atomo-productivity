"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { T, useT } from "@/components/i18n";
import { homeHouse, type HouseSummary } from "@/lib/household/home";

/** Você: what the house needs from this person now. Only for whoever has a house, and only with something to show. */
export default function HouseCard() {
  const t = useT();
  const [house, setHouse] = useState<HouseSummary | null>(null);
  useEffect(() => {
    let alive = true;
    const load = () => fetch("/api/household", { cache: "no-store" }).then(r => r.ok ? r.json() : null).then(d => { if (alive && d) setHouse(homeHouse(d)); }).catch(() => undefined);
    void load();
    const again = () => { if (document.visibilityState === "visible") void load(); };
    document.addEventListener("visibilitychange", again);
    return () => { alive = false; document.removeEventListener("visibilitychange", again); };
  }, []);
  if (!house || (!house.tasks.length && !house.alone)) return null;
  return (
    <section aria-labelledby="home-house" className="rounded-2xl border border-emerald-300/30 bg-emerald-500/[0.06] p-4">
      <div className="flex items-center justify-between gap-2">
        <h2 id="home-house" className="min-w-0 truncate font-bold">🏠 {house.name}</h2>
        <Link href="/casa" className="inline-flex min-h-11 shrink-0 items-center text-sm font-semibold text-emerald-200"><T>{"Abrir a casa →"}</T></Link>
      </div>
      {house.tasks.length ? (
        <ul>
          {house.tasks.map(task => (
            <li key={task.id}><Link href="/casa" className="flex min-h-12 flex-col justify-center border-t border-white/10 py-2 text-sm">
              <span className="truncate text-white">{task.title}</span>
              <span className={`text-xs ${task.late ? "text-amber-200" : "text-slate-300"}`}>{[
                task.late ? t("Atrasada") : task.today ? t("Hoje") : "",
                task.mine ? t("Você") : task.assignee ?? t("Sem responsável"),
                task.total ? t("{done} de {total} itens", { done: task.done, total: task.total }) : "",
              ].filter(Boolean).join(" · ")}</span>
            </Link></li>
          ))}
        </ul>
      ) : <p className="text-sm text-slate-300"><T>{"Nada aberto na casa agora. Que tal anotar a lista de compras?"}</T></p>}
      {house.more > 0 && <p className="mt-1 text-xs text-slate-300">{t(house.more === 1 ? "e mais {n} tarefa" : "e mais {n} tarefas", { n: house.more })}</p>}
      {house.alone && <Link href="/casa#casa-pessoas" className="mt-3 flex min-h-11 items-center justify-center rounded-xl border border-emerald-300/40 px-4 text-sm font-semibold text-emerald-100"><T>{"Chamar quem mora com você"}</T></Link>}
    </section>
  );
}
