"use client";

import { ReactNode, useEffect, useState } from "react";
import UniverseNav from "@/components/universe-nav";
import MikaHelpDesk from "@/components/mika-help-desk";
import OrganizaTabs from "./organiza-tabs";
import { PAGE_WIDTH } from "@/components/planet-header";
import EventReminders from "./event-reminders";
import { VyraModuleContext, VyraNavigationContext } from "./vyra-module-context";

type VyraWorkspaceProps = {
  children: ReactNode;
};

export default function VyraWorkspace({
  children,
}: VyraWorkspaceProps) {
  const [activeModule, setActiveModule] = useState("home");
  const [focusedTaskId, setFocusedTaskId] = useState<string | null>(null);
  const [quickAction, setQuickAction] = useState<string | null>(null);

  // Simplificação 06/12: Resumo, Agendamentos, Evolução, Finanças e Saúde ficam ocultos (dados preservados).
  const validModules = ["home", "vyra-ai", "vyra-planner", "vyra-tasks", "vyra-calendar", "vyra-settings"];

  // Persist the active workspace section in the URL so refresh and browser
  // navigation preserve the user's context without relying on local storage.
  useEffect(() => {
    const syncFromUrl = () => {
      const requested = decodeURIComponent(window.location.hash.slice(1));
      // "#calendar-feed" (atalho "No celular"): open the Agenda and go straight to the phone calendar link.
      if (requested === "calendar-feed") {
        setActiveModule("vyra-calendar");
        window.setTimeout(() => document.getElementById("calendar-feed-title")?.scrollIntoView({ behavior: "smooth", block: "center" }), 400);
        return;
      }
      setActiveModule(requested === "vyra-planner" ? "vyra-tasks" : validModules.includes(requested) ? requested : "home");
      window.scrollTo({ top: 0, left: 0, behavior: "instant" });
    };
    syncFromUrl();
    window.addEventListener("hashchange", syncFromUrl);
    return () => window.removeEventListener("hashchange", syncFromUrl);
  }, []);

  const navigateTo = (module: string) => {
    setActiveModule(module);
    // Reset the scroll position when changing sections, including returning Home.
    window.scrollTo({ top: 0, left: 0, behavior: "instant" });
    const url = new URL(window.location.href);
    url.hash = module === "home" ? "" : module;
    window.history.replaceState(window.history.state, "", url.toString());
  };

  const navigateToQuickAction = (action: string) => {
    setQuickAction(action);
    navigateTo("vyra-tasks");
  };

  const navigateToTask = (taskId: string) => {
    setFocusedTaskId(taskId);
    navigateTo("vyra-tasks");
  };



  return (
    <VyraNavigationContext.Provider value={{ activeModule, navigateTo, focusedTaskId, navigateToTask, quickAction, navigateToQuickAction }}>
    <VyraModuleContext.Provider value={activeModule}>
    <div className="min-w-0 pb-[calc(6rem+env(safe-area-inset-bottom))] lg:pb-0">
      <UniverseNav active="organiza" />
      <div className={PAGE_WIDTH}>
        <OrganizaTabs />
        <div className="min-w-0">
          {activeModule === "vyra-calendar" && <div className="mb-3 rounded-xl border border-white/10 bg-slate-900/70 p-3"><EventReminders showControls /></div>}
          {activeModule !== "vyra-calendar" && <EventReminders />}
          {children}
        </div>
      </div>
      <MikaHelpDesk page="Organiza" />
    </div>
    </VyraModuleContext.Provider>
    </VyraNavigationContext.Provider>
  );
}