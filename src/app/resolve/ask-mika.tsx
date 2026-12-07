"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { saveCloudEvent } from "@/lib/event-cloud";

type Action =
  | { kind: "restaurants" | "hotel" | "route" | "uber" | "whatsapp" | "search"; label: string; href: string }
  | { kind: "calendar"; label: string; event: { title: string; startsAt: string; endsAt: string; location: string | null } };
type Plan = { summary: string; steps: string[]; actions: Action[] };

const ICON: Record<Action["kind"], string> = { restaurants: "🍽️", hotel: "🏨", route: "🗺️", uber: "🚗", whatsapp: "💬", search: "🔎", calendar: "📅" };
const EXAMPLES = ["Jantar sexta às 20h, algo italiano perto de casa", "Vou a BH quinta e volto sábado, preciso de hotel", "Marcar dentista terça às 15h e chegar no horário", "Convidar amigos para um churrasco no domingo"];
/** Current position rounded to ~100 m; null when unavailable or not allowed. */
function currentPosition(): Promise<{ lat: number; lng: number } | null> {
  if (typeof navigator === "undefined" || !("geolocation" in navigator)) return Promise.resolve(null);
  return new Promise(resolve => navigator.geolocation.getCurrentPosition(
    p => resolve({ lat: Math.round(p.coords.latitude * 1000) / 1000, lng: Math.round(p.coords.longitude * 1000) / 1000 }),
    () => resolve(null),
    { enableHighAccuracy: false, timeout: 7000, maximumAge: 10 * 60_000 },
  ));
}
const when = (iso: string) => new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo", weekday: "short", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }).format(new Date(iso));

/** "Peça à MIKA": natural-language request → plan with ready-to-tap actions. The person confirms everything. */
export default function AskMika({ initial = "" }: { initial?: string }) {
  const [text, setText] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [plan, setPlan] = useState<Plan | null>(null);
  const [saved, setSaved] = useState<Record<number, "saving" | "done" | string>>({});
  const [locationOn, setLocationOn] = useState(false);
  const [locationNote, setLocationNote] = useState("");
  useEffect(() => {
    let alive = true;
    let on = false;
    try { on = localStorage.getItem("myryra_use_location") === "1"; } catch { /* ignore */ }
    queueMicrotask(() => { if (alive) setLocationOn(on); });
    return () => { alive = false; };
  }, []);
  function toggleLocation() {
    const next = !locationOn;
    setLocationOn(next); setLocationNote("");
    try { localStorage.setItem("myryra_use_location", next ? "1" : "0"); } catch { /* ignore */ }
    if (next) void currentPosition().then(p => { if (!p) { setLocationOn(false); setLocationNote("Não consegui acessar sua localização. Libere a permissão no navegador ou cadastre seu endereço em Meus gostos."); } });
  }

  async function ask(request: string) {
    const value = request.trim();
    if (value.length < 4 || busy) return;
    setBusy(true); setError(""); setPlan(null); setSaved({});
    try {
      const here = locationOn ? await currentPosition() : null;
      const r = await fetch("/api/mika/concierge-plan", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ request: value, ...(here ?? {}) }) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) { setError(j.error || "A MIKA não conseguiu agora."); return; }
      setPlan(j);
    } catch { setError("A MIKA não conseguiu agora. Tente de novo."); } finally { setBusy(false); }
  }
  async function addToAgenda(i: number, ev: { title: string; startsAt: string; endsAt: string; location: string | null }) {
    setSaved(s => ({ ...s, [i]: "saving" }));
    try {
      await saveCloudEvent({ title: ev.title, startsAt: ev.startsAt, endsAt: ev.endsAt, location: ev.location ?? undefined, notes: "Criado pela MIKA (Resolve)", eventType: "appointment", category: "personal" });
      setSaved(s => ({ ...s, [i]: "done" }));
    } catch (e) { setSaved(s => ({ ...s, [i]: e instanceof Error ? e.message : "Não foi possível adicionar." })); }
  }

  return (
    <section aria-labelledby="ask-mika-title" className="rounded-2xl border border-violet-400/40 bg-gradient-to-br from-violet-950/60 to-[#0b1124] p-5">
      <h2 id="ask-mika-title" className="text-lg font-bold">✦ Peça à MIKA</h2>
      <p className="mt-1 text-sm text-slate-300">Diga o que precisa resolver. A MIKA monta o plano com seus gostos e deixa tudo a um toque: restaurantes, hotel, Uber, mensagem e agenda.</p>
      <form onSubmit={e => { e.preventDefault(); void ask(text); }} className="mt-3 space-y-2">
        <textarea value={text} onChange={e => setText(e.target.value)} maxLength={500} rows={2} aria-label="O que você precisa resolver?" placeholder="Ex.: jantar sexta às 20h com minha esposa, algo italiano perto de casa"
          className="w-full rounded-xl border border-white/15 bg-slate-950 p-3 text-sm text-white placeholder:text-slate-500" />
        <div className="flex flex-wrap items-center gap-2">
          <button type="submit" disabled={busy || text.trim().length < 4} className="min-h-11 rounded-xl bg-violet-600 px-5 text-sm font-semibold hover:bg-violet-500 disabled:opacity-40">{busy ? "Preparando..." : "Resolver"}</button>
          <button type="button" onClick={toggleLocation} aria-pressed={locationOn} className={`min-h-11 rounded-xl border px-3 text-xs font-semibold ${locationOn ? "border-emerald-400/60 bg-emerald-500/10 text-emerald-100" : "border-white/15 text-slate-200 hover:bg-white/10"}`}>📍 {locationOn ? "Usando sua localização" : "Usar minha localização"}</button>
          {!plan && !busy && EXAMPLES.slice(0, 3).map(x => <button key={x} type="button" onClick={() => { setText(x); void ask(x); }} className="rounded-full border border-white/15 px-3 py-1.5 text-xs text-slate-200 hover:bg-white/10">{x}</button>)}
        </div>
      </form>
      {locationNote && <p role="status" className="mt-2 text-xs text-amber-200">{locationNote} <Link href="/meus-gostos" className="underline">Meus gostos</Link></p>}
      {error && <p role="alert" className="mt-3 text-sm text-rose-200">{error}{/limite|interações/i.test(error) && <> <Link href="/planos" className="underline">Ver planos</Link></>}</p>}
      {plan && (
        <div className="mt-4 space-y-3" aria-live="polite">
          <p className="text-sm">{plan.summary}</p>
          {plan.steps.length > 0 && <ol className="list-decimal space-y-1 pl-5 text-sm text-slate-300">{plan.steps.map(s => <li key={s}>{s}</li>)}</ol>}
          <div className="grid gap-2 sm:grid-cols-2">
            {plan.actions.map((a, i) => a.kind === "calendar" ? (
              <div key={i} className="rounded-xl border border-emerald-400/40 bg-emerald-500/[0.07] p-3 sm:col-span-2">
                <p className="text-sm font-semibold">📅 {a.event.title}</p>
                <p className="text-xs text-slate-300">{when(a.event.startsAt)}{a.event.location ? ` · ${a.event.location}` : ""}</p>
                {saved[i] === "done"
                  ? <p className="mt-2 text-xs text-emerald-200">Na agenda ✓ A MIKA vai avisar a hora de sair e o que levar. <Link href="/hoje" className="underline">Ver Hoje</Link></p>
                  : <button type="button" disabled={saved[i] === "saving"} onClick={() => void addToAgenda(i, a.event)} className="mt-2 min-h-10 rounded-lg bg-emerald-500 px-3 text-xs font-semibold text-emerald-950 disabled:opacity-50">{saved[i] === "saving" ? "Adicionando..." : a.label || "Adicionar à agenda"}</button>}
                {saved[i] && saved[i] !== "done" && saved[i] !== "saving" && <p role="alert" className="mt-1 text-xs text-rose-200">{saved[i]}</p>}
              </div>
            ) : (
              <a key={i} href={a.href} target="_blank" rel="noopener noreferrer" className="flex min-h-12 items-center gap-2 rounded-xl border border-white/15 bg-white/[0.04] px-3 text-sm font-semibold hover:bg-white/10">
                <span aria-hidden="true">{ICON[a.kind]}</span><span className="min-w-0 flex-1">{a.label}</span><span aria-hidden="true" className="text-slate-400">↗</span>
              </a>
            ))}
          </div>
          <p className="text-xs text-slate-400">A MIKA prepara e você confirma. Nada é reservado ou pago automaticamente.</p>
        </div>
      )}
    </section>
  );
}
