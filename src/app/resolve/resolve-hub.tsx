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
    // Shortcuts (Viagem, Decidir, Passagem) point at a tool by #id: open the folded section it lives in, scroll and focus.
    let tries = 0;
    const openHash = () => {
      const id = window.location.hash.slice(1);
      const el = id ? document.getElementById(id) : null;
      // Some tools render after their data loads (e.g. the price watch): try again for a few seconds.
      if (!el) { if (id && tries++ < 12) t = window.setTimeout(openHash, 300); return; }
      for (let d = el.closest("details"); d; d = d.parentElement?.closest("details") ?? null) d.open = true;
      el.scrollIntoView({ block: "start", behavior: "smooth" });
      const field = el.closest("section")?.querySelector<HTMLTextAreaElement | HTMLInputElement>("textarea, input:not([type=hidden])");
      field?.focus({ preventScroll: true });
    };
    let t = window.setTimeout(openHash, 150);
    const onHash = () => { tries = 0; openHash(); };
    window.addEventListener("hashchange", onHash);
    return () => { alive = false; window.clearTimeout(t); window.removeEventListener("hashchange", onHash); };
  }, []);
  const datesOk = !checkIn || !checkOut || checkOut > checkIn;
  const booking = `https://www.booking.com/searchresults.pt-br.html?ss=${enc(city)}${checkIn ? `&checkin=${checkIn}` : ""}${checkOut ? `&checkout=${checkOut}` : ""}&group_adults=${guests}`;
  const restaurants = `https://www.google.com/maps/search/?api=1&query=${enc(`${food || "restaurantes"} em ${foodCity}`)}`;

  return (
    <div className="space-y-4">
      {/* One thing on screen: ask the MIKA. Everything else is folded below. */}
      <AskMika key={ask} initial={ask} />
      <details className="group/more rounded-2xl border border-white/10 bg-white/[0.03]">
        <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-2 px-4 text-sm font-semibold text-slate-200">
          <span><T>{"🧰 Mais ferramentas"}</T> <span className="font-normal text-slate-400"><T>{"Decidir · Preço de passagem · Favoritos · Faça você mesmo"}</T></span></span>
          <span aria-hidden="true" className="transition group-open/more:rotate-180">⌄</span>
        </summary>
        <div className="space-y-4 p-3 pt-0">
      <DecideCard />
      <PriceWatchCard />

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

      <details className="group rounded-2xl border border-white/10 bg-white/[0.03]">
        <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between px-4 text-sm font-semibold text-slate-200">
          <span><T>{"🧰 Prefere fazer você mesmo?"}</T> <span className="font-normal text-slate-400"><T>{"Ir a um lugar · Hotel · Onde comer"}</T></span></span>
          <span aria-hidden="true" className="transition group-open:rotate-180">⌄</span>
        </summary>
        <div className="space-y-4 p-3 pt-0">
        <section className="rounded-2xl border border-white/10 bg-white/[0.04] p-5">
          <h2 className="font-semibold"><T>{"🚗 Ir a algum lugar"}</T></h2>
          <form onSubmit={e => { e.preventDefault(); setGoingTo(place.trim()); }} className="mt-3 flex gap-2">
            <input value={place} onChange={e => setPlace(e.target.value)} maxLength={160} placeholder={tx("Endereço ou nome do lugar")} aria-label={tx("Para onde você vai?")} className={input} />
            <button type="submit" disabled={!place.trim()} className="shrink-0 rounded-xl bg-violet-600 px-4 text-sm font-semibold disabled:opacity-40"><T>{"Ir"}</T></button>
          </form>
          {goingTo && <QuickTripActions title={goingTo} location={goingTo} />}
        </section>

        <section className="rounded-2xl border border-white/10 bg-white/[0.04] p-5">
          <h2 className="font-semibold"><T>{"🏨 Hospedagem"}</T></h2>
          <div className="mt-3 grid gap-2 sm:grid-cols-2">
            <input value={city} onChange={e => setCity(e.target.value)} maxLength={80} placeholder="Cidade" aria-label={tx("Cidade da hospedagem")} className={input + " sm:col-span-2"} />
            <label className="text-xs text-slate-300"><T>{"Entrada"}</T><input type="date" value={checkIn} onChange={e => setCheckIn(e.target.value)} className={input + " mt-1"} /></label>
            <label className="text-xs text-slate-300"><T>{"Saída"}</T><input type="date" value={checkOut} onChange={e => setCheckOut(e.target.value)} className={input + " mt-1"} /></label>
            <label className="text-xs text-slate-300"><T>{"Pessoas"}</T><select value={guests} onChange={e => setGuests(Number(e.target.value))} className={input + " mt-1"}>{[1, 2, 3, 4, 5, 6].map(n => <option key={n} value={n}>{n}</option>)}</select></label>
          </div>
          {!datesOk && <p role="alert" className="mt-2 text-xs text-rose-200"><T>{"A saída precisa ser depois da entrada."}</T></p>}
          <a href={city.trim() && datesOk ? booking : undefined} aria-disabled={!city.trim() || !datesOk} target="_blank" rel="noopener noreferrer" className={`mt-3 inline-flex min-h-11 items-center rounded-xl px-4 text-sm font-semibold ${city.trim() && datesOk ? "bg-sky-500 text-sky-950" : "pointer-events-none bg-white/10 text-slate-400"}`}><T>{"Ver hotéis disponíveis ↗"}</T></a>
        </section>

        <section className="rounded-2xl border border-white/10 bg-white/[0.04] p-5">
          <h2 className="font-semibold"><T>{"🍽️ Onde comer"}</T></h2>
          <div className="mt-3 grid gap-2 sm:grid-cols-2">
            <input value={food} onChange={e => setFood(e.target.value)} maxLength={40} placeholder={tx("Tipo de comida (ex.: japonesa)")} aria-label={tx("Tipo de comida")} className={input} />
            <input value={foodCity} onChange={e => setFoodCity(e.target.value)} maxLength={80} placeholder={tx("Bairro ou cidade")} aria-label={tx("Bairro ou cidade")} className={input} />
          </div>
          {tastes?.likes && tastes.likes.length > 0 && <div className="mt-2 flex flex-wrap gap-2">{tastes.likes.slice(0, 6).map(l => <button key={l} type="button" onClick={() => setFood(l)} className={`rounded-full border px-3 py-1 text-xs ${food === l ? "border-amber-300 bg-amber-300/20 text-amber-100" : "border-white/15 text-slate-200 hover:bg-white/10"}`}>{l}</button>)}</div>}
          <a href={foodCity.trim() ? restaurants : undefined} aria-disabled={!foodCity.trim()} target="_blank" rel="noopener noreferrer" className={`mt-3 inline-flex min-h-11 items-center rounded-xl px-4 text-sm font-semibold ${foodCity.trim() ? "bg-amber-400 text-amber-950" : "pointer-events-none bg-white/10 text-slate-400"}`}><T>{"Ver restaurantes ↗"}</T></a>
        </section>
        </div>
      </details>

      <Link href="/meus-gostos" className="flex items-center gap-3 rounded-2xl border border-fuchsia-400/30 bg-fuchsia-950/20 p-4 hover:bg-fuchsia-900/30">
        <span aria-hidden="true" className="text-2xl">💜</span>
        <span className="min-w-0 flex-1"><strong className="block text-sm"><T>{"Meus gostos"}</T></strong><span className="block text-xs text-slate-300"><T>{"Transporte, comida, orçamento e favoritos que a MIKA usa para resolver do seu jeito."}</T></span></span>
        <span aria-hidden="true">→</span>
      </Link>

      <p className="px-2 text-center text-xs text-slate-500"><T>{"A MIKA prepara e você confirma. Nada é reservado ou pago automaticamente. Em breve: MIKA no WhatsApp e reservas com parceiros."}</T></p>
        </div>
      </details>
    </div>
  );
}
