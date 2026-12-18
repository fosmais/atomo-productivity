"use client";

import { T, useT } from "@/components/i18n";
import DecideCard from "./decide-card";
import PriceWatchCard from "./price-watch";
import Link from "next/link";
import { useEffect, useState } from "react";
import QuickTripActions from "@/components/quick-trip-actions";
import AskMika from "./ask-mika";

type Favorite = { name: string; kind: "restaurante" | "hotel" | "outro"; address?: string };
type Tastes = { likes?: string[]; city?: string; favorites?: Favorite[] };
type Tool = "viagem" | "decidir" | "passagem" | "comer" | "hotel" | "ir";
const TRIP = "Planejar uma viagem para ";
/** Old links (Telegram, shortcuts, bookmarks) still land on the right tool. */
const HASH_TOOL: Record<string, Tool> = { "decide-title": "decidir", "preco-title": "passagem", decidir: "decidir", passagem: "passagem", comer: "comer", hotel: "hotel", ir: "ir" };
const focusAsk = () => window.setTimeout(() => {
  const box = document.getElementById("ask-mika-title")?.closest("section");
  box?.scrollIntoView({ block: "start", behavior: "smooth" });
  const field = box?.querySelector<HTMLTextAreaElement>("textarea");
  if (field) { field.focus({ preventScroll: true }); field.setSelectionRange(field.value.length, field.value.length); }
}, 120);

const input = "w-full rounded-xl border border-white/15 bg-slate-950 p-3 text-sm text-white placeholder:text-slate-500";
const enc = encodeURIComponent;

/** Resolve: the MIKA prepares, you confirm. Nothing is booked or paid automatically. */
export default function ResolveHub() {
  const tx = useT();
  const [place, setPlace] = useState("");
  const [goingTo, setGoingTo] = useState("");
  const [city, setCity] = useState("");
  const [checkIn, setCheckIn] = useState("");
  const [checkOut, setCheckOut] = useState("");
  const [guests, setGuests] = useState(2);
  const [food, setFood] = useState("");
  const [foodCity, setFoodCity] = useState("");
  const [tastes, setTastes] = useState<Tastes | null>(null);
  const [ask, setAsk] = useState("");
  const [tool, setTool] = useState<Tool | null>(null);
  useEffect(() => {
    let alive = true;
    const q = new URLSearchParams(window.location.search).get("q");
    if (q) queueMicrotask(() => { if (alive) setAsk(q.slice(0, 500)); });
    fetch("/api/me/tastes", { cache: "no-store" }).then(r => r.ok ? r.json() : null).then(j => {
      if (!alive || !j?.tastes) return;
      const t = j.tastes as Tastes;
      setTastes(t);
      if (t.city) { setFoodCity(c => c || t.city!); setCity(c => c || t.city!); }
    }).catch(() => undefined);
    const fromHash = () => {
      const id = window.location.hash.slice(1);
      if (id === "ask-mika-title") { focusAsk(); return; }
      const picked = HASH_TOOL[id];
      if (picked) { setTool(picked); window.setTimeout(() => document.getElementById("resolve-tool")?.scrollIntoView({ block: "start", behavior: "smooth" }), 150); }
    };
    const t = window.setTimeout(fromHash, 0);
    window.addEventListener("hashchange", fromHash);
    return () => { alive = false; window.clearTimeout(t); window.removeEventListener("hashchange", fromHash); };
  }, []);
  const datesOk = !checkIn || !checkOut || checkOut > checkIn;
  const booking = `https://www.booking.com/searchresults.pt-br.html?ss=${enc(city)}${checkIn ? `&checkin=${checkIn}` : ""}${checkOut ? `&checkout=${checkOut}` : ""}&group_adults=${guests}`;
  const restaurants = `https://www.google.com/maps/search/?api=1&query=${enc(`${food || "restaurantes"} em ${foodCity}`)}`;

  const tools: { id: Tool; label: string }[] = [
    { id: "viagem", label: "✈️ Viagem" }, { id: "decidir", label: "🤔 Decidir" }, { id: "passagem", label: "🎫 Passagem" },
    { id: "comer", label: "🍽️ Onde comer" }, { id: "hotel", label: "🏨 Hotel" }, { id: "ir", label: "🚗 Ir a um lugar" },
  ];
  const pick = (id: Tool) => {
    if (id === "viagem") { setTool(null); setAsk(a => a.startsWith(TRIP) ? a : TRIP); focusAsk(); return; }
    setTool(t => t === id ? null : id);
  };

  return (
    <div className="space-y-4">
      {/* One place for everything the MIKA solves: ask in your words, or tap a tool. */}
      <AskMika key={ask} initial={ask} />
      <nav aria-label={tx("Ferramentas do Resolve")} className="-mx-1 flex snap-x gap-2 overflow-x-auto px-1 pb-1">
        {tools.map(b => (
          <button key={b.id} type="button" aria-pressed={tool === b.id} onClick={() => pick(b.id)}
            className={`min-h-11 shrink-0 snap-start rounded-full border px-4 text-sm font-semibold ${tool === b.id ? "border-violet-300 bg-violet-600 text-white" : "border-white/15 bg-white/[0.04] text-slate-100 hover:bg-white/10"}`}>
            {tx(b.label)}
          </button>
        ))}
      </nav>

      <div id="resolve-tool" className="scroll-mt-24 space-y-4">
      {tool === "decidir" && <DecideCard />}
      {tool === "passagem" && <PriceWatchCard />}

      {tool === "ir" && (
        <section className="rounded-2xl border border-white/10 bg-white/[0.04] p-5">
          <h2 className="font-semibold"><T>{"🚗 Ir a algum lugar"}</T></h2>
          <form onSubmit={e => { e.preventDefault(); setGoingTo(place.trim()); }} className="mt-3 flex gap-2">
            <input autoFocus value={place} onChange={e => setPlace(e.target.value)} maxLength={160} placeholder={tx("Endereço ou nome do lugar")} aria-label={tx("Para onde você vai?")} className={input} />
            <button type="submit" disabled={!place.trim()} className="shrink-0 rounded-xl bg-violet-600 px-4 text-sm font-semibold disabled:opacity-40"><T>{"Ir"}</T></button>
          </form>
          {goingTo && <QuickTripActions title={goingTo} location={goingTo} />}
        </section>
      )}

      {tool === "hotel" && (
        <section className="rounded-2xl border border-white/10 bg-white/[0.04] p-5">
          <h2 className="font-semibold"><T>{"🏨 Hospedagem"}</T></h2>
          <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
            <input autoFocus value={city} onChange={e => setCity(e.target.value)} maxLength={80} placeholder="Cidade" aria-label={tx("Cidade da hospedagem")} className={input + " sm:col-span-2 lg:col-span-1"} />
            <label className="text-xs text-slate-300"><T>{"Entrada"}</T><input type="date" value={checkIn} onChange={e => setCheckIn(e.target.value)} className={input + " mt-1"} /></label>
            <label className="text-xs text-slate-300"><T>{"Saída"}</T><input type="date" value={checkOut} onChange={e => setCheckOut(e.target.value)} className={input + " mt-1"} /></label>
            <label className="text-xs text-slate-300"><T>{"Pessoas"}</T><select value={guests} onChange={e => setGuests(Number(e.target.value))} className={input + " mt-1"}>{[1, 2, 3, 4, 5, 6].map(n => <option key={n} value={n}>{n}</option>)}</select></label>
          </div>
          {!datesOk && <p role="alert" className="mt-2 text-xs text-rose-200"><T>{"A saída precisa ser depois da entrada."}</T></p>}
          <a href={city.trim() && datesOk ? booking : undefined} aria-disabled={!city.trim() || !datesOk} target="_blank" rel="noopener noreferrer" className={`mt-3 inline-flex min-h-11 items-center rounded-xl px-4 text-sm font-semibold ${city.trim() && datesOk ? "bg-sky-500 text-sky-950" : "pointer-events-none bg-white/10 text-slate-400"}`}><T>{"Ver hotéis disponíveis ↗"}</T></a>
        </section>
      )}

      {tool === "comer" && (
        <section className="rounded-2xl border border-white/10 bg-white/[0.04] p-5">
          <h2 className="font-semibold"><T>{"🍽️ Onde comer"}</T></h2>
          <div className="mt-3 grid gap-2 sm:grid-cols-2">
            <input autoFocus value={food} onChange={e => setFood(e.target.value)} maxLength={40} placeholder={tx("Tipo de comida (ex.: japonesa)")} aria-label={tx("Tipo de comida")} className={input} />
            <input value={foodCity} onChange={e => setFoodCity(e.target.value)} maxLength={80} placeholder={tx("Bairro ou cidade")} aria-label={tx("Bairro ou cidade")} className={input} />
          </div>
          {tastes?.likes && tastes.likes.length > 0 && <div className="mt-2 flex flex-wrap gap-2">{tastes.likes.slice(0, 6).map(l => <button key={l} type="button" onClick={() => setFood(l)} className={`rounded-full border px-3 py-1 text-xs ${food === l ? "border-amber-300 bg-amber-300/20 text-amber-100" : "border-white/15 text-slate-200 hover:bg-white/10"}`}>{l}</button>)}</div>}
          <a href={foodCity.trim() ? restaurants : undefined} aria-disabled={!foodCity.trim()} target="_blank" rel="noopener noreferrer" className={`mt-3 inline-flex min-h-11 items-center rounded-xl px-4 text-sm font-semibold ${foodCity.trim() ? "bg-amber-400 text-amber-950" : "pointer-events-none bg-white/10 text-slate-400"}`}><T>{"Ver restaurantes ↗"}</T></a>
        </section>
      )}
      </div>

      {tastes?.favorites && tastes.favorites.length > 0 && (
        <section aria-labelledby="fav-title">
          <h2 id="fav-title" className="mb-2 px-1 text-sm font-semibold text-slate-200"><T>{"💜 Seus lugares favoritos"}</T></h2>
          <div className="-mx-3 flex snap-x gap-3 overflow-x-auto px-3 pb-2">
            {tastes.favorites.slice(0, 8).map(f => (
              <div key={f.name} className="w-64 shrink-0 snap-start rounded-2xl border border-fuchsia-400/25 bg-fuchsia-950/20 p-3">
                <p className="truncate text-sm font-semibold">{f.kind === "restaurante" ? "🍽️" : f.kind === "hotel" ? "🏨" : "📍"} {f.name}</p>
                <QuickTripActions title={f.name} location={f.address || `${f.name}${tastes.city ? `, ${tastes.city}` : ""}`} />
              </div>
            ))}
          </div>
        </section>
      )}

      <Link href="/meus-gostos" className="flex items-center gap-3 rounded-2xl border border-fuchsia-400/30 bg-fuchsia-950/20 p-4 hover:bg-fuchsia-900/30">
        <span aria-hidden="true" className="text-2xl">💜</span>
        <span className="min-w-0 flex-1"><strong className="block text-sm"><T>{"Meus gostos"}</T></strong><span className="block text-xs text-slate-300"><T>{"Transporte, comida, orçamento e favoritos que a MIKA usa para resolver do seu jeito."}</T></span></span>
        <span aria-hidden="true">→</span>
      </Link>

      <p className="px-2 text-center text-xs text-slate-500"><T>{"A MIKA prepara e você confirma. Nada é reservado ou pago automaticamente."}</T></p>
    </div>
  );
}
