"use client";

import { useEffect, useState } from "react";
import { useT } from "@/components/i18n";

/** Each person picks the app's colors. Saved on this device; applied before paint by the script in the root layout. */
export const THEME_KEY = "myryra:theme";
export const THEMES = [
  { id: "myryra", label: "MYRYRA (roxo)", bg: "#070b1a", card: "#1e1b4b", accent: "#7c3aed" },
  { id: "areia", label: "Areia e coral (claro)", bg: "#fdfbf7", card: "#f7f1e8", accent: "#e85d3f" },
  { id: "grafite", label: "Grafite e laranja", bg: "#121110", card: "#1c1a18", accent: "#ea580c" },
  { id: "verde", label: "Verde-água", bg: "#0b1a17", card: "#11241f", accent: "#0d9488" },
] as const;
export type ThemeId = (typeof THEMES)[number]["id"];

export function applyTheme(id: ThemeId) {
  const root = document.documentElement;
  if (id === "myryra") delete root.dataset.theme; else root.dataset.theme = id;
  const color = THEMES.find(t => t.id === id)?.bg ?? "#070b1a";
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", color);
}

export default function ThemePicker({ compact = false }: { compact?: boolean }) {
  const t = useT();
  const [current, setCurrent] = useState<ThemeId>("myryra");
  useEffect(() => {
    let alive = true;
    queueMicrotask(() => {
      if (!alive) return;
      try { const saved = localStorage.getItem(THEME_KEY); if (THEMES.some(x => x.id === saved)) setCurrent(saved as ThemeId); } catch { /* storage unavailable */ }
    });
    return () => { alive = false; };
  }, []);
  function choose(id: ThemeId) {
    setCurrent(id);
    applyTheme(id);
    try { if (id === "myryra") localStorage.removeItem(THEME_KEY); else localStorage.setItem(THEME_KEY, id); } catch { /* storage unavailable */ }
  }
  return (
    <div className={compact ? "" : "space-y-3 rounded-xl border border-white/15 bg-slate-900/75 p-4"}>
      {!compact && <><h3 className="font-semibold text-white">{t("Cores do app")}</h3>
        <p className="text-sm text-slate-400">{t("Escolha as cores que você prefere. Fica salvo neste aparelho.")}</p></>}
      <div role="radiogroup" aria-label={t("Cores do app")} className="grid grid-cols-2 gap-2">
        {THEMES.map(th => (
          <button key={th.id} type="button" role="radio" aria-checked={current === th.id} onClick={() => choose(th.id)}
            className={`rounded-xl border p-2 text-left text-sm ${current === th.id ? "border-violet-400 ring-2 ring-violet-400/40" : "border-white/15"}`}>
            <span aria-hidden="true" className="mb-2 flex h-12 items-center gap-1.5 rounded-lg p-2" style={{ background: th.bg }}>
              <span className="h-full flex-1 rounded" style={{ background: th.card }} />
              <span className="h-4 w-8 rounded" style={{ background: th.accent }} />
            </span>
            <span className="text-slate-200">{current === th.id ? "✓ " : ""}{t(th.label)}</span>
          </button>
        ))}
      </div>
    </div>
  );
}
