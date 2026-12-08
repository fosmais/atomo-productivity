"use client";

import { useEffect, useState, type ReactNode } from "react";

type Section = "appearance" | "security" | "integrations" | "data";
const sections: { id: Section; icon: string; title: string; description: string }[] = [
  { id: "appearance", icon: "◐", title: "Aparência", description: "Personalize as cores e o visual da plataforma." },
  { id: "security", icon: "◇", title: "Conta e segurança", description: "Altere sua senha e proteja o acesso à sua conta." },
  { id: "integrations", icon: "▦", title: "Google Calendar", description: "Conecte sua agenda Google e gerencie permissões." },
  { id: "data", icon: "✦", title: "Dados e suporte", description: "Recupere itens excluídos e envie sugestões." },
];

export default function SettingsCards({ appearance, security, integrations, data, footer }: {
  appearance: ReactNode; security: ReactNode; integrations: ReactNode; data: ReactNode; footer: ReactNode;
}) {
  const [active, setActive] = useState<Section | null>(null);
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.has("google_calendar")) {
      let active = true;
      queueMicrotask(() => { if (active) setActive("integrations"); });
      return () => { active = false; };
    }
  }, []);
  const panels = { appearance, security, integrations, data };
  return <div className="w-full min-w-0 space-y-4">
    <ul className="divide-y divide-white/5 overflow-hidden rounded-2xl border border-white/10 bg-slate-900/60" aria-label="Categorias de preferências">
      {sections.filter(section => panels[section.id] !== null).map(section => <li key={section.id}><button type="button" aria-expanded={active === section.id} onClick={() => setActive(current => current === section.id ? null : section.id)}
        className={`flex min-h-14 w-full items-center gap-3 px-4 text-left transition focus-visible:outline-2 focus-visible:outline-violet-400 ${active === section.id ? "bg-violet-500/15" : "hover:bg-white/[0.04]"}`}>
        <span className="w-6 text-center text-lg text-violet-300" aria-hidden="true">{section.icon}</span>
        <span className="min-w-0 flex-1"><span className="block text-sm font-semibold text-white">{section.title}</span><span className="block truncate text-xs text-slate-400">{section.description}</span></span>
        <span aria-hidden="true" className={`text-slate-400 transition ${active === section.id ? "rotate-90" : ""}`}>›</span>
      </button></li>)}
    </ul>
    {active && <section className="min-w-0 rounded-2xl border border-violet-400/30 bg-slate-950/35 p-3 sm:p-5" aria-label={sections.find(item => item.id === active)?.title}>
      <div className="mb-3 flex items-center justify-between gap-3">
        <h3 className="text-base font-semibold text-white">{sections.find(item => item.id === active)?.title}</h3>
        <button type="button" onClick={() => setActive(null)} className="rounded-lg border border-white/20 px-3 py-1.5 text-xs text-slate-200 hover:bg-white/10">Fechar</button>
      </div>
      {panels[active]}
    </section>}
    <div className="rounded-2xl border border-white/10 bg-slate-900/50 p-4">{footer}</div>
  </div>;
}
