"use client";

import { T } from "@/components/i18n";

import { useEffect, useState, type KeyboardEvent, type ReactNode } from "react";
import { useVyraNavigation } from "./vyra-module-context";

type View = "tasks" | "today" | "intelligence" | "focus";

const sections: { id: View; icon: string; title: string; description: string }[] = [
  { id: "tasks", icon: "☑", title: "Minhas tarefas", description: "Metas, planos e quadro" },
  { id: "today", icon: "☼", title: "Meu dia", description: "Prioridades e rotina" },
  { id: "intelligence", icon: "✧", title: "Planejamento inteligente", description: "Copiloto e replanejamento" },
  { id: "focus", icon: "◎", title: "Foco e evolução", description: "Produtividade e progresso" },
];

export default function TaskPlanningCards({ tasks, today, intelligence, focus }: {
  tasks: ReactNode;
  today: ReactNode;
  intelligence: ReactNode;
  focus: ReactNode;
}) {
  const [active, setActive] = useState<View>("tasks");
  const { activeModule, quickAction } = useVyraNavigation();
  useEffect(() => {
    if (activeModule !== "vyra-tasks" || !quickAction) return;
    let active = true;
    queueMicrotask(() => { if (active) setActive("tasks"); });
    const timer = window.setTimeout(() => {
      const details = document.querySelector<HTMLDetailsElement>(`[data-feature-id="${quickAction}"]`);
      if (details) {
        details.open = true;
        details.scrollIntoView({ behavior: "smooth", block: "center" });
        if (quickAction === "capture") {
          window.setTimeout(() => window.dispatchEvent(new Event("myryra:focus-quick-capture")), 100);
        } else if (quickAction === "goals") {
          window.setTimeout(() => document.querySelector<HTMLInputElement>('[aria-label="Nome da meta"]')?.focus({ preventScroll: true }), 100);
        }
      }
    }, 80);
    return () => { active = false; window.clearTimeout(timer); };
  }, [activeModule, quickAction]);
  // Organiza › Início shortcuts open a specific view (Meu dia, Foco, Planejar).
  useEffect(() => {
    const onView = (e: Event) => { const v = (e as CustomEvent<string>).detail; if (sections.some(x => x.id === v)) setActive(v as View); };
    window.addEventListener("myryra:planner-view", onView);
    return () => window.removeEventListener("myryra:planner-view", onView);
  }, []);
  const panels: Record<View, ReactNode> = { tasks, today, intelligence, focus };

  function selectSection(id: View) {
    setActive(id);
    if (id === "tasks") {
      window.requestAnimationFrame(() => {
        const kanban = document.querySelector<HTMLDetailsElement>('[data-feature-id="kanban"]');
        if (kanban) {
          kanban.open = true;
          kanban.scrollIntoView({ behavior: "smooth", block: "start" });
        }
      });
    }
    if (id === "focus") {
      window.requestAnimationFrame(() => {
        const focusPanel = document.querySelector<HTMLDetailsElement>('[data-feature-id="planning-focus"]');
        if (focusPanel) focusPanel.open = true;
      });
    }
  }

  function onTabKeyDown(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    if (!["ArrowRight", "ArrowLeft", "Home", "End"].includes(event.key)) return;
    event.preventDefault();
    const next = event.key === "Home" ? 0
      : event.key === "End" ? sections.length - 1
      : (index + (event.key === "ArrowRight" ? 1 : -1) + sections.length) % sections.length;
    selectSection(sections[next].id);
    document.getElementById(`planning-tab-${sections[next].id}`)?.focus();
  }

  return (
    <div className="min-w-0 space-y-5">
      <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden" role="tablist" aria-label="Áreas de tarefas e planejamento">
        {sections.map((section, index) => (
          <button
            key={section.id}
            id={`planning-tab-${section.id}`}
            type="button"
            role="tab"
            aria-selected={active === section.id}
            tabIndex={active === section.id ? 0 : -1}
            onKeyDown={event => onTabKeyDown(event, index)}
            aria-controls={`planning-panel-${section.id}`}
            onClick={() => selectSection(section.id)}
            title={section.description}
            className={`min-h-10 shrink-0 rounded-full border px-4 text-sm font-medium transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-violet-400 ${active === section.id ? "border-violet-400 bg-violet-500/20 text-white" : "border-white/10 text-slate-300 hover:border-violet-400/40 hover:text-white"}`}
          >
            <span aria-hidden="true" className="mr-1 text-violet-300">{section.icon}</span><T>{section.title}</T>
          </button>
        ))}
      </div>
      {sections.map(section => (
        <section
          key={section.id}
          id={`planning-panel-${section.id}`}
          role="tabpanel"
          aria-labelledby={`planning-tab-${section.id}`}
          hidden={active !== section.id}
          className={active === section.id ? "min-w-0" : "hidden"}
        >
          {panels[section.id]}
        </section>
      ))}
      <details className="rounded-xl border border-white/10 bg-transparent p-3 text-xs text-slate-200">
        <summary className="cursor-pointer text-slate-400">Qual a diferença entre plano, compromisso e tarefa?</summary>
        <div className="mt-3 grid gap-3 sm:grid-cols-3">
          <div><strong className="text-white">🎯 Plano</strong><p className="mt-1 text-slate-300">Um objetivo com várias etapas. Ex.: organizar uma viagem.</p></div>
          <div><strong className="text-white">📅 Compromisso</strong><p className="mt-1 text-slate-300">Algo com data e horário definidos. Ex.: consulta às 15h.</p></div>
          <div><strong className="text-white">☑ Tarefa</strong><p className="mt-1 text-slate-300">Uma ação para concluir. Ex.: comprar as passagens.</p></div>
        </div>
        <p className="mt-3 text-xs text-violet-200">Dica: um plano pode gerar tarefas e compromissos. Peça ajuda à MIKA para decidir por onde começar.</p>
      </details>
    </div>
  );
}
