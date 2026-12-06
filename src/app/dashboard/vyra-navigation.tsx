"use client";

import { useState } from "react";
import Link from "next/link";

// Universe navigation: the dashboard is the "Organiza" planet; other planets are separate pages.
const primaryItems = [
  { id: "planet:/hoje", label: "Você", icon: "◉", hint: "Seu dia, conquistas e conta" },
  { id: "planet:/journey", label: "Planeja", icon: "◈", hint: "Sonhos viram jornadas" },
  { id: "planet:/mika-professora", label: "Ensina", icon: "✎", hint: "Aulas e revisões" },
  { id: "spaces", label: "Organiza", icon: "▦", hint: "Agenda, tarefas, finanças e saúde" },
  { id: "planet:/resolve", label: "Resolve", icon: "⚡", hint: "A MIKA resolve para você" },
];

const secondaryItems = [
  { id: "home", label: "Resumo", icon: "⌂" },
  { id: "vyra-tasks", label: "Tarefas", icon: "✓" },
  { id: "vyra-calendar", label: "Agenda", icon: "▦" },
  { id: "vyra-performance", label: "Evolução", icon: "◈" },
  { id: "vyra-finance", label: "Finanças", icon: "◇" },
  { id: "vyra-health", label: "Saúde", icon: "♡" },
  { id: "vyra-scheduling", label: "Agendamentos", icon: "⏱" },
  { id: "vyra-ai", label: "Conversa com a MIKA", icon: "✦" },
  { id: "vyra-settings", label: "Minha conta", icon: "⚙" },
];

type VyraNavigationProps = {
  activeModule?: string;
  onModuleChange?: (module: string) => void;
};

export default function VyraNavigation({
  activeModule,
  onModuleChange,
}: VyraNavigationProps) {
  const [localActive, setLocalActive] = useState("home");
  const [moreOpen, setMoreOpen] = useState(false);

  const current = activeModule ?? localActive;

  function navigateTo(id: string) {
    if (onModuleChange) {
      onModuleChange(id);
    } else {
      setLocalActive(id);
      document.getElementById(id)?.scrollIntoView({
        behavior: "smooth",
        block: "start",
      });
    }

    setMoreOpen(false);
  }

  function navigationButton(
    item: { id: string; label: string; icon: string; hint?: string }
  ) {
    const selected = item.id === "spaces" ? true : current === item.id;
    if (item.id.startsWith("planet:")) return (
      <Link key={item.id} href={item.id.slice(7)} title={item.hint} className="flex min-w-0 flex-col items-center justify-center gap-1 rounded-xl px-2 py-2 text-[11px] font-medium text-slate-300 hover:bg-slate-800/80 hover:text-white lg:w-full lg:flex-row lg:justify-start lg:gap-3 lg:px-3 lg:py-3 lg:text-sm focus-visible:outline-2 focus-visible:outline-violet-400"><span className="text-xl" aria-hidden="true">{item.icon}</span><span className="truncate">{item.label}</span></Link>
    );

    return (
      <button
        key={item.id}
        type="button"
        onClick={() => item.id === "spaces" ? setMoreOpen((value) => !value) : navigateTo(item.id)}
        aria-expanded={item.id === "spaces" ? moreOpen : undefined}
        aria-current={selected ? "page" : undefined}
        title={item.hint ?? item.label}
        className={`flex min-w-0 flex-col items-center justify-center gap-1 rounded-xl border border-transparent px-2 py-2 text-[11px] font-medium transition-colors lg:w-full lg:flex-row lg:justify-start lg:gap-3 lg:px-3 lg:py-3 lg:text-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-400 ${
          selected
            ? "border-violet-400/70 bg-violet-400/15 text-white shadow-sm shadow-violet-950/20"
            : "text-slate-300 hover:border-violet-400/30 hover:bg-slate-800/80 hover:text-white"
        }`}
      >
        <span className="text-xl leading-none lg:text-lg" aria-hidden="true">
          {item.icon}
        </span>
        <span className="truncate">{item.label}</span>
      </button>
    );
  }

  return (
    <>
      <nav
        aria-label="Navegação da MYRYRA"
        className="fixed inset-x-0 bottom-0 z-40 border-t border-violet-400/20 bg-[#081321]/95 px-2 pb-[env(safe-area-inset-bottom)] pt-2 shadow-2xl shadow-violet-950/30 backdrop-blur-xl lg:sticky lg:top-6 lg:inset-x-auto lg:bottom-auto lg:w-full lg:rounded-2xl lg:border lg:border-white/15 lg:bg-[#101b30]/95 lg:p-3"
      >
        <div className="grid grid-cols-5 gap-1 lg:grid-cols-1 lg:gap-2">
          {primaryItems.map(navigationButton)}
        </div>

        <div className="hidden border-t border-white/10 pt-2 lg:mt-2 lg:block">
          <div
            id="vyra-secondary-navigation"
            className="grid grid-cols-1 gap-1 pb-1"
          >
            <div className="space-y-1">{secondaryItems.map(navigationButton)}            </div>
          </div>
        </div>
      </nav>

      {moreOpen && <div className="fixed inset-x-3 bottom-[calc(5.5rem+env(safe-area-inset-bottom))] z-50 rounded-2xl border border-violet-400/30 bg-[#101b30] p-3 shadow-2xl lg:hidden" role="region" aria-label="Organiza: ferramentas" id="vyra-mobile-tools">
        <div className="mb-3 flex items-center justify-between"><span className="text-sm font-semibold text-white">Organiza</span><button type="button" onClick={() => setMoreOpen(false)} aria-label="Fechar espaços" className="rounded-lg px-3 py-1 text-slate-200">Fechar</button></div>
        <div className="grid grid-cols-2 gap-2">{secondaryItems.map(item => (
          <button key={item.id} type="button" onClick={() => navigateTo(item.id)} aria-current={current === item.id ? "page" : undefined} className={`flex min-h-12 items-center gap-2 rounded-xl border px-3 py-2 text-left text-sm ${current === item.id ? "border-violet-400 bg-violet-400/15 text-white" : "border-white/10 bg-slate-800 text-slate-200"}`}><span aria-hidden="true">{item.icon}</span>{item.label}</button>
        ))}</div>
      </div>}
    </>
  );
}