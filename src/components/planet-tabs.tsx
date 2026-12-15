"use client";

import { T } from "@/components/i18n";

import { createContext, useContext, useEffect, useState, type ReactNode } from "react";

export type PlanetTab = { id: string; label: string; icon?: string; anchors?: string[] };
const Ctx = createContext<{ active: string; mobileOnly: boolean }>({ active: "", mobileOnly: false });

/**
 * Same pattern as Organiza: the planet's sections as tabs, one section at a time (no long scroll).
 * Deep links keep working: "#journey-tools" opens the tab that contains it, then scrolls to it.
 * mobileOnly keeps the desktop layout (all sections visible) and uses tabs only on the phone.
 */
export default function PlanetTabs({ tabs, children, mobileOnly = false, label }: { tabs: PlanetTab[]; children: ReactNode; mobileOnly?: boolean; label: string }) {
  const [active, setActive] = useState(tabs[0]?.id ?? "");
  useEffect(() => {
    const fromHash = () => {
      const h = decodeURIComponent(window.location.hash.slice(1));
      if (!h) return;
      const tab = tabs.find(t => t.id === h || t.anchors?.includes(h));
      if (!tab) return;
      setActive(tab.id);
      if (h !== tab.id) requestAnimationFrame(() => document.getElementById(h)?.scrollIntoView({ block: "start" }));
    };
    queueMicrotask(fromHash);
    window.addEventListener("hashchange", fromHash);
    return () => window.removeEventListener("hashchange", fromHash);
  }, [tabs]);
  function choose(id: string) {
    setActive(id);
    const url = new URL(window.location.href);
    url.hash = id;
    window.history.replaceState(window.history.state, "", url.toString());
    document.getElementById(`tabs-${label}`)?.scrollIntoView({ block: "nearest" });
  }
  return (
    <Ctx.Provider value={{ active, mobileOnly }}>
      <nav id={`tabs-${label}`} aria-label={label} className={`sticky top-0 z-20 -mx-3 mb-4 flex gap-2 overflow-x-auto bg-[#070b1a]/95 px-3 py-2 backdrop-blur [scrollbar-width:none] sm:-mx-6 sm:px-6 [&::-webkit-scrollbar]:hidden ${mobileOnly ? "lg:hidden" : "lg:top-16"}`}>
        {tabs.map(t => (
          <button key={t.id} type="button" onClick={() => choose(t.id)} aria-current={active === t.id ? "page" : undefined}
            className={`min-h-10 shrink-0 rounded-full border px-4 text-sm font-medium transition ${active === t.id ? "border-violet-400 bg-violet-500/20 text-white" : "border-white/10 text-slate-300 hover:border-violet-400/40 hover:text-white"}`}>
            {t.icon && <span aria-hidden="true" className="mr-1">{t.icon}</span>}<T>{t.label}</T>
          </button>
        ))}
      </nav>
      {children}
    </Ctx.Provider>
  );
}

/** One section of a PlanetTabs. Hidden sections stay mounted, so forms and drafts are kept. */
export function TabPanel({ id, children, className = "" }: { id: string; children: ReactNode; className?: string }) {
  const { active, mobileOnly } = useContext(Ctx);
  const on = active === id;
  return <div data-tab={id} className={`${on ? "" : mobileOnly ? "hidden lg:block" : "hidden"} ${className}`.trim()}>{children}</div>;
}
