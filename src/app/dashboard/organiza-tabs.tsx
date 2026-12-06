"use client";

import GlobalSearch from "./global-search";
import { useVyraNavigation } from "./vyra-module-context";

export const ORGANIZA_SECTIONS = [
  { id: "home", label: "Resumo" },
  { id: "vyra-tasks", label: "Tarefas" },
  { id: "vyra-calendar", label: "Agenda" },
  { id: "vyra-performance", label: "Evolução" },
  { id: "vyra-finance", label: "Finanças" },
  { id: "vyra-health", label: "Saúde" },
  { id: "vyra-scheduling", label: "Agendamentos" },
  { id: "vyra-settings", label: "Minha conta" },
] as const;

/** Organiza planet: its sections as tabs under the universe bar (same pattern on every planet). */
export default function OrganizaTabs() {
  const { activeModule, navigateTo } = useVyraNavigation();
  return (
    <div className="mb-5 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div><p className="text-xs font-bold uppercase tracking-[.2em] text-violet-300">▦ Organiza</p><h1 className="mt-1 text-2xl font-bold">Sua vida organizada</h1></div>
        <GlobalSearch />
      </div>
      <nav aria-label="Seções do Organiza" className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1">
        {ORGANIZA_SECTIONS.map(s => (
          <button key={s.id} type="button" onClick={() => navigateTo(s.id)} aria-current={activeModule === s.id ? "page" : undefined}
            className={`min-h-10 shrink-0 rounded-full border px-4 text-sm font-medium transition ${activeModule === s.id ? "border-violet-400 bg-violet-500/20 text-white" : "border-white/10 text-slate-300 hover:border-violet-400/40 hover:text-white"}`}>
            {s.label}
          </button>
        ))}
      </nav>
    </div>
  );
}
