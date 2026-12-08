"use client";

import GlobalSearch from "./global-search";
import OrganizaHome from "./organiza-home";
import PlanetHeader from "@/components/planet-header";
import { useVyraNavigation } from "./vyra-module-context";

export const ORGANIZA_SECTIONS = [
  { id: "home", label: "Início" },
  { id: "vyra-tasks", label: "Tarefas" },
  { id: "vyra-calendar", label: "Agenda" },
  { id: "vyra-settings", label: "Conta" },
] as const;

/** Organiza planet: its sections as tabs under the universe bar (same pattern on every planet). */
export default function OrganizaTabs() {
  const { activeModule, navigateTo } = useVyraNavigation();
  return (
    <div className="mb-5 space-y-3">
      <PlanetHeader planet="organiza" title="Sua vida organizada" subtitle="Tarefas, agenda e sua conta em um só lugar." actions={<GlobalSearch />} />
      <nav aria-label="Seções do Organiza" className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1">
        {ORGANIZA_SECTIONS.map(s => (
          <button key={s.id} type="button" onClick={() => navigateTo(s.id)} aria-current={activeModule === s.id ? "page" : undefined}
            className={`min-h-10 shrink-0 rounded-full border px-4 text-sm font-medium transition ${activeModule === s.id ? "border-violet-400 bg-violet-500/20 text-white" : "border-white/10 text-slate-300 hover:border-violet-400/40 hover:text-white"}`}>
            {s.label}
          </button>
        ))}
      </nav>
      {activeModule === "home" && <OrganizaHome />}
    </div>
  );
}
