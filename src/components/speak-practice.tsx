"use client";

import { useEffect, useState } from "react";
import { extractPhrases, similarity } from "@/lib/learning/speech";

type Recognition = { lang: string; interimResults: boolean; maxAlternatives: number; onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null; onerror: (() => void) | null; onend: (() => void) | null; start: () => void; stop: () => void };
type RecognitionCtor = new () => Recognition;

/** "你好 (nǐ hǎo)" → "你好": the romanization helps reading but is not what is spoken. */
const core = (phrase: string) => phrase.replace(/\s*\([^)]*\)/g, "").trim() || phrase;

function speak(text: string, lang: string, onEnd?: () => void, onBoundary?: (charIndex: number) => void) {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
  window.speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.lang = lang;
  u.rate = lang.startsWith("pt") ? 1 : 0.9;
  const voice = window.speechSynthesis.getVoices().find(v => v.lang.replace("_", "-").toLowerCase().startsWith(lang.toLowerCase().slice(0, 2)));
  if (voice) u.voice = voice;
  if (onEnd) { u.onend = onEnd; u.onerror = onEnd; }
  if (onBoundary) u.onboundary = e => onBoundary(e.charIndex);
  window.speechSynthesis.speak(u);
}

/** 🔊 listen to the explanation; for language lessons, listen + repeat each phrase and get feedback. */
export default function SpeakPractice({ text, lang }: { text: string; lang: { code: string; name: string } | null }) {
  const [canSpeak, setCanSpeak] = useState(false);
  const [Rec, setRec] = useState<RecognitionCtor | null>(null);
  const [listening, setListening] = useState<string | null>(null);
  const [result, setResult] = useState<Record<string, { said: string; score: number }>>({});
  const [playback, setPlayback] = useState<"idle" | "playing" | "paused">("idle");
  const [position, setPosition] = useState(0);
  useEffect(() => {
    let alive = true;
    const w = window as unknown as { SpeechRecognition?: RecognitionCtor; webkitSpeechRecognition?: RecognitionCtor };
    const ctor = w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
    queueMicrotask(() => { if (!alive) return; setCanSpeak("speechSynthesis" in window); setRec(() => ctor); });
    return () => { alive = false; };
  }, []);
  if (!canSpeak) return null;
  const phrases = lang ? extractPhrases(text, lang.code) : [];

  // Pause = stop and remember the last word spoken; resume = speak the rest. Works on every phone
  // (speechSynthesis.pause() is unreliable on Android).
  const plain = text.replace(/\*\*/g, "");
  function playFrom(offset: number) {
    const rest = plain.slice(offset);
    if (!rest.trim()) { setPlayback("idle"); setPosition(0); return; }
    setPlayback("playing");
    speak(rest, "pt-BR", () => setPlayback(p => (p === "paused" ? p : "idle")), i => setPosition(offset + i));
  }
  function listen() { setPosition(0); playFrom(0); }
  function pause() { setPlayback("paused"); window.speechSynthesis.cancel(); }
  function resume() { playFrom(position); }
  function stop() { setPlayback("idle"); setPosition(0); window.speechSynthesis.cancel(); }

  function practice(phrase: string) {
    if (!Rec || !lang) return;
    const r = new Rec();
    r.lang = lang.code; r.interimResults = false; r.maxAlternatives = 1;
    setListening(phrase);
    r.onresult = e => {
      const said = e.results[0]?.[0]?.transcript ?? "";
      setResult(prev => ({ ...prev, [phrase]: { said, score: similarity(said, core(phrase)) } }));
    };
    r.onerror = () => setListening(null);
    r.onend = () => setListening(null);
    try { r.start(); } catch { setListening(null); }
  }

  return (
    <div className="mt-2 space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        {playback === "idle"
          ? <button type="button" onClick={listen} className="inline-flex min-h-10 items-center gap-1 rounded-lg border border-white/15 px-3 text-xs hover:bg-white/10">🔊 Ouvir explicação</button>
          : <>
              {playback === "playing"
                ? <button type="button" onClick={pause} aria-label="Pausar" className="inline-flex min-h-10 items-center gap-1 rounded-lg border border-white/15 px-3 text-xs hover:bg-white/10">⏸ Pausar</button>
                : <button type="button" onClick={resume} aria-label="Continuar" className="inline-flex min-h-10 items-center gap-1 rounded-lg border border-white/15 px-3 text-xs hover:bg-white/10">▶ Continuar</button>}
              <button type="button" onClick={stop} aria-label="Parar" className="inline-flex min-h-10 items-center gap-1 rounded-lg border border-white/15 px-3 text-xs hover:bg-white/10">⏹ Parar</button>
            </>}
      </div>
      {phrases.length > 0 && lang && (
        <div className="space-y-1.5 rounded-lg border border-sky-300/25 bg-sky-400/[0.06] p-2">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-sky-200">Pratique a pronúncia ({lang.name})</p>
          {phrases.map(p => {
            const r = result[p];
            return (
              <div key={p} className="flex flex-wrap items-center gap-2 text-xs">
                <span className="min-w-0 flex-1 font-medium">{p}</span>
                <button type="button" onClick={() => speak(core(p), lang.code)} aria-label={`Ouvir ${p}`} className="min-h-9 rounded-lg border border-white/15 px-2.5 hover:bg-white/10">🔊</button>
                {Rec && <button type="button" onClick={() => practice(p)} disabled={listening !== null} aria-label={`Repetir ${p}`} className="min-h-9 rounded-lg border border-white/15 px-2.5 hover:bg-white/10 disabled:opacity-50">{listening === p ? "🎙️ Ouvindo..." : "🎤 Repetir"}</button>}
                {r && <span className={`w-full ${r.score >= 0.8 ? "text-emerald-300" : r.score >= 0.5 ? "text-amber-200" : "text-rose-200"}`}>{r.score >= 0.8 ? "✅ Ótimo!" : r.score >= 0.5 ? "Quase lá!" : "Vamos de novo:"} ouvi “{r.said || "…"}”</span>}
              </div>
            );
          })}
          {!Rec && <p className="text-[11px] text-slate-400">Para repetir falando, use o Chrome no celular ou no computador.</p>}
        </div>
      )}
    </div>
  );
}
