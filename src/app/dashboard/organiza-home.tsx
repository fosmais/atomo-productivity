"use client";

import { useRouter } from "next/navigation";
import { useVyraNavigation } from "./vyra-module-context";
import OrganizaShelves from "./organiza-shelves";

type Tile = { label: string; icon: string; go: () => void };

/** Organiza, "formato Amazon": round shortcuts to every tool + what needs attention. Modules open on tap. */
export default function OrganizaHome() {
  const { navigateTo, navigateToQuickAction } = useVyraNavigation();
  const router = useRouter();
  const view = (v: "tasks" | "today" | "intelligence" | "focus") => () => {
    navigateTo("vyra-tasks");
    window.setTimeout(() => window.dispatchEvent(new CustomEvent("myryra:planner-view", { detail: v })), 50);
  };
  const tiles: Tile[] = [
    { label: "Tarefas", icon: "☑", go: view("tasks") },
    { label: "Meu dia", icon: "☼", go: view("today") },
    { label: "Nova ideia", icon: "＋", go: () => navigateToQuickAction?.("capture") },
    { label: "Agenda", icon: "📅", go: () => navigateTo("vyra-calendar") },
    { label: "Casa", icon: "🏠", go: () => router.push("/casa") },
    { label: "Foco", icon: "◎", go: view("focus") },
    { label: "Planejar", icon: "✧", go: view("intelligence") },
    { label: "No celular", icon: "📲", go: () => { navigateTo("vyra-calendar"); window.setTimeout(() => document.getElementById("calendar-feed-title")?.scrollIntoView({ behavior: "smooth", block: "center" }), 150); } },
    { label: "Conta", icon: "⚙️", go: () => navigateTo("vyra-settings") },
  ];
  return (
    <div className="space-y-5">
      <nav aria-label="Atalhos do Organiza" className="-mx-3 flex gap-2 overflow-x-auto px-3 pb-1 [scrollbar-width:none] sm:-mx-6 sm:px-6 lg:mx-0 lg:flex-wrap lg:px-0 [&::-webkit-scrollbar]:hidden">
        {tiles.map(t => (
          <button key={t.label} type="button" onClick={t.go} className="flex shrink-0 flex-col items-center rounded-xl p-1 hover:bg-white/[0.05]">
            <span aria-hidden="true" className="flex h-12 w-12 items-center justify-center rounded-full border border-white/10 bg-white/[0.06] text-xl">{t.icon}</span>
            <span className="mt-1 block w-16 truncate text-center text-[11px] text-slate-300">{t.label}</span>
          </button>
        ))}
      </nav>
      <OrganizaShelves emptyState={
        <div className="rounded-2xl border border-emerald-300/25 bg-emerald-500/[0.06] p-4 text-sm">
          <p className="font-semibold">Tudo em dia ✨</p>
          <p className="mt-1 text-xs text-slate-300">Nada atrasado e nenhum compromisso nos próximos 7 dias.</p>
          <button type="button" onClick={() => navigateToQuickAction?.("capture")} className="mt-3 min-h-10 rounded-xl bg-emerald-500 px-3 text-xs font-semibold text-emerald-950">＋ Anotar uma tarefa</button>
        </div>
      } />
    </div>
  );
}
