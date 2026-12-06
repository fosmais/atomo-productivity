"use client";

import { useEffect, useState } from "react";

const palettes = {
  violet: ["MYRYRA (padrão)", "#070b1a", "#15132e", "#8b5cf6"],
  flow: ["Azul profundo", "#081321", "#162d48", "#60a5fa"],
  navy: ["Midnight Blue", "#071a32", "#193e60", "#38bdf8"],
  graphite: ["Grafite", "#18181b", "#303038", "#a1a1aa"],
  emerald: ["Esmeralda", "#08251e", "#154437", "#34d399"],
  sunset: ["Sunset", "#321a19", "#593126", "#fb923c"],
  rose: ["Rose", "#30152b", "#512343", "#f472b6"],
} as const;
type Theme = keyof typeof palettes;
const key = "myryra:background-theme:v1";
function readTheme(): Theme {
  try {
    const value = localStorage.getItem(key);
    if (value && Object.prototype.hasOwnProperty.call(palettes, value)) return value as Theme;
  } catch { /* storage unavailable */ }
  return "violet";
}
function applyTheme(value: Theme) {
  const root = document.getElementById("dashboard-top")?.parentElement;
  if (!root) return;
  const [, background, surface, accent] = palettes[value];
  root.style.background = background;
  root.style.setProperty("--myryra-surface", surface);
  root.style.setProperty("--myryra-accent", accent);
  root.dataset.myryraTheme = value;
}
export function DashboardThemeInitializer() {
  useEffect(() => { applyTheme(readTheme()); }, []);
  return null;
}
export default function ThemePreferences() {
  const [theme, setTheme] = useState<Theme>("violet");
  useEffect(() => {
    let active = true;
    queueMicrotask(() => { if (active) { const saved = readTheme(); setTheme(saved); applyTheme(saved); } });
    return () => { active = false; };
  }, []);
  return <div className="space-y-3 rounded-xl border border-white/15 bg-slate-900/75 p-4">
    <h3 className="font-semibold text-white">Aparência da tela</h3>
    <p className="text-sm text-slate-400">Personalize o fundo, os cartões e os destaques. A escolha é salva neste navegador.</p>
    <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">{(Object.keys(palettes) as Theme[]).map(value => {
      const [label, background, surface, accent] = palettes[value];
      return <button key={value} type="button" aria-pressed={theme === value} onClick={() => {
        setTheme(value); applyTheme(value);
        try { localStorage.setItem(key, value); } catch { /* storage unavailable */ }
      }} className={`rounded-xl border p-2 text-sm text-white ${theme === value ? "border-violet-300" : "border-white/15"}`}>
        <span className="mb-2 flex h-14 items-center gap-1 rounded-lg p-2" style={{ background }}><span className="h-full flex-1 rounded" style={{ background: surface }} /><span className="h-3 w-5 rounded" style={{ background: accent }} /></span>{label}
      </button>;
    })}</div>
  </div>;
}
