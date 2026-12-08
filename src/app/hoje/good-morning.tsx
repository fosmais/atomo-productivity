"use client";

import { useEffect, useState } from "react";
import { saveCloudPlan } from "@/lib/plan-cloud";

type Recognition = { lang: string; interimResults: boolean; maxAlternatives: number; onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null; onerror: (() => void) | null; onend: (() => void) | null; start: () => void };
type RecognitionCtor = new () => Recognition;

/** Builds what the MIKA says (pure, exported for tests). */
export function morningScript(p: { hello: string; firstName: string; weather?: string; items: string[] }) {
  const parts = [`${p.hello}${p.firstName ? `, ${p.firstName}` : ""}!`];
  if (p.weather) parts.push(p.weather);
  if (p.items.length) parts.push(`Hoje você tem: ${p.items.slice(0, 4).join("; ")}.`);
  else parts.push("Seu dia está livre. Que tal dar um passo pequeno no seu sonho?");
  parts.push("Quer anotar alguma coisa? É só falar, por exemplo: anotar comprar pão.");
  return parts.join(" ");
}

/** "Bom dia com a MIKA": she reads your day aloud and listens for one command. Browser voice only, no cost. */
export default function GoodMorning({ script }: { script: string }) {
  const [can, setCan] = useState<{ speak: boolean; listen: RecognitionCtor | null } | null>(null);
  const [phase, setPhase] = useState<"idle" | "speaking" | "listening" | string>("idle");
  useEffect(() => {
    let alive = true;
    const w = window as unknown as { SpeechRecognition?: RecognitionCtor; webkitSpeechRecognition?: RecognitionCtor };
    queueMicrotask(() => { if (alive) setCan({ speak: "speechSynthesis" in window, listen: w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null }); });
    return () => { alive = false; };
  }, []);
  if (!can?.speak) return null;

  function listen() {
    if (!can?.listen) { setPhase("idle"); return; }
    const r = new can.listen();
    r.lang = "pt-BR"; r.interimResults = false; r.maxAlternatives = 1;
    setPhase("listening");
    r.onresult = e => void act((e.results[0]?.[0]?.transcript ?? "").trim());
    r.onerror = () => setPhase("idle");
    r.onend = () => setPhase(p => (p === "listening" ? "idle" : p));
    try { r.start(); } catch { setPhase("idle"); }
  }
  async function act(said: string) {
    if (!said) { setPhase("idle"); return; }
    const task = said.match(/^(?:anotar|anota|lembrar de|lembra de)\s+(.{2,200})$/i)?.[1];
    if (task) {
      try {
        await saveCloudPlan("Tarefas por voz", [{ id: crypto.randomUUID(), title: task.charAt(0).toUpperCase() + task.slice(1), priority: "Normal", dueDate: null, completed: false }]);
        window.dispatchEvent(new Event("myryra:tasks-updated"));
        say(`Anotado: ${task}.`); setPhase(`✅ Anotado: ${task}`);
      } catch { setPhase("Não consegui anotar agora."); }
      return;
    }
    if (/agenda/i.test(said)) { window.location.href = "/dashboard#vyra-calendar"; return; }
    if (/miss[aã]o|jornada/i.test(said)) { window.location.href = "/journey#journey-trail"; return; }
    window.dispatchEvent(new CustomEvent("myryra:open-mika", { detail: said }));
    setPhase("idle");
  }
  function say(text: string, then?: () => void) {
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = "pt-BR"; u.rate = 1.02;
    const voice = window.speechSynthesis.getVoices().find(v => v.lang.replace("_", "-").toLowerCase().startsWith("pt"));
    if (voice) u.voice = voice;
    if (then) u.onend = then;
    window.speechSynthesis.speak(u);
  }
  function start() { setPhase("speaking"); say(script, listen); }

  const label = phase === "speaking" ? "Parar" : phase === "listening" ? "Ouvindo, pode falar" : "Bom dia com a MIKA: ouvir meu dia";
  return (
    <div className="relative shrink-0">
      <button type="button" aria-label={label} title={label} onClick={phase === "speaking" ? () => { window.speechSynthesis.cancel(); setPhase("idle"); } : start}
        className={`grid h-11 w-11 place-items-center rounded-full border text-lg transition ${phase === "listening" ? "animate-pulse border-emerald-300 bg-emerald-500/20" : "border-violet-300/40 bg-violet-500/15 hover:bg-violet-500/25"}`}>
        <span aria-hidden="true">{phase === "speaking" ? "⏹" : phase === "listening" ? "🎙️" : "🔊"}</span>
      </button>
      {phase !== "idle" && phase !== "speaking" && phase !== "listening" && <span role="status" className="absolute right-0 top-12 z-10 w-48 rounded-lg bg-emerald-900/90 px-2 py-1 text-[11px] text-emerald-100">{phase}</span>}
    </div>
  );
}
