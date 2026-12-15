import { T } from "@/components/i18n";
import type { ReactNode } from "react";
import { PLANETS, type PlanetId } from "@/lib/universe/planets";

/** Single page width for every planet (keep in sync with UniverseNav). See docs/DESIGN_SYSTEM.md. */
export const PAGE_WIDTH = "mx-auto w-full max-w-6xl";

/** Standard planet header: eyebrow (icon + planet), title, one line, optional actions on the right. */
export default function PlanetHeader({ planet, title, subtitle, actions, mascot = false }: {
  planet: PlanetId; title: ReactNode; subtitle?: ReactNode; actions?: ReactNode; mascot?: boolean;
}) {
  const p = PLANETS.find(x => x.id === planet);
  return (
    <header className="flex flex-wrap items-center gap-4 rounded-[24px] border border-violet-400/30 bg-gradient-to-br from-[#26104d] via-[#151330] to-[#0b1124] p-5">
      {mascot && <img src="/myka-transparente.png" alt="" className="h-14 w-14 shrink-0 object-contain" />}
      <div className="min-w-0 flex-1">
        <p className="text-[11px] font-bold uppercase tracking-[.2em] text-violet-200"><span aria-hidden="true">{p?.icon}</span> {p?.label ? <T>{p.label}</T> : null}</p>
        <h1 className="mt-1 text-2xl font-bold">{typeof title === "string" ? <T>{title}</T> : title}</h1>
        {subtitle && <p className="mt-1 text-sm text-slate-300">{typeof subtitle === "string" ? <T>{subtitle}</T> : subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </header>
  );
}
