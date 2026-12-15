"use client";

import { useT } from "@/components/i18n";

import { DREAMS, type Dream } from "@/lib/dreams/catalog";

/** Start a ready-made "Sonhos do Brasil" journey in the planner (title + context for the MIKA). */
export function startDream(dream: Dream) {
  window.dispatchEvent(new CustomEvent("myryra:prefill-goal", { detail: { goal: dream.label, context: dream.context } }));
  const target = document.getElementById("journey-create") ?? document.getElementById("journey-create-details");
  target?.scrollIntoView({ behavior: "smooth", block: "start" });
}

/** "Sonhos do Brasil": one tap fills the planner with the dream and what the MIKA should cover. ?goal= / ?dream= are handled by the planner. */
export default function GoalChips({ compact = false }: { compact?: boolean }) {
  const tx = useT();
  return (
    <div>
      {!compact && <p className="mb-2 text-xs text-slate-400">Os sonhos mais citados pelos brasileiros (Sebrae/GEM 2025):</p>}
      <ul className="flex flex-wrap gap-2" aria-label={tx("Sonhos do Brasil")}>
        {DREAMS.map(dream => (
          <li key={dream.slug}>
            <button type="button" onClick={() => startDream(dream)} className="min-h-10 rounded-full border border-violet-300/30 bg-white/[0.05] px-3 text-sm text-violet-100 transition hover:border-violet-300/70 hover:bg-violet-500/15">
              <span aria-hidden="true" className="mr-1">{dream.emoji}</span>{dream.label}
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
