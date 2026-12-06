"use client";

import { useEffect, useState } from "react";

type Tastes = { likes?: string[]; transport?: string; homeAddress?: string };
let tastesPromise: Promise<Tastes> | null = null;
function loadTastes(): Promise<Tastes> {
  tastesPromise ??= fetch("/api/me/tastes", { cache: "no-store" }).then(r => r.ok ? r.json() : { tastes: {} }).then(j => (j.tastes ?? {}) as Tastes).catch(() => ({}));
  return tastesPromise;
}
const enc = encodeURIComponent;
const MODE: Record<string, string> = { transporte_publico: "transit", a_pe: "walking", bicicleta: "bicycling" };
const btn = "inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-violet-400/40 px-3 text-xs font-semibold text-violet-100 hover:bg-violet-500/10";

/** One-tap concierge actions for an appointment with a physical address. Opens partner apps pre-filled; nothing is booked or paid automatically. */
export default function QuickTripActions({ title, location }: { title: string; location: string }) {
  const [tastes, setTastes] = useState<Tastes>({});
  useEffect(() => { let alive = true; void loadTastes().then(t => { if (alive) setTastes(t); }); return () => { alive = false; }; }, []);
  const place = location.trim();
  if (!place || /^https?:\/\//i.test(place)) return null;
  const mode = MODE[tastes.transport ?? ""] ?? "driving";
  const origin = tastes.homeAddress ? `&origin=${enc(tastes.homeAddress)}` : "";
  const like = tastes.likes?.[0];
  const uber = `https://m.uber.com/ul/?action=setPickup&pickup=my_location&dropoff[formatted_address]=${enc(place)}&dropoff[nickname]=${enc(title.slice(0, 60))}`;
  const route = `https://www.google.com/maps/dir/?api=1&destination=${enc(place)}&travelmode=${mode}${origin}`;
  const whatsapp = `https://wa.me/?text=${enc(`Estou a caminho de "${title}" (${place}).`)}`;
  const food = `https://www.google.com/maps/search/?api=1&query=${enc(`${like ? like + " " : "restaurantes "}perto de ${place}`)}`;
  return (
    <div className="mt-2 flex flex-wrap gap-2" aria-label="Ações rápidas da MIKA Concierge">
      {tastes.transport !== "transporte_publico" && tastes.transport !== "a_pe" && tastes.transport !== "bicicleta" &&
        <a href={uber} target="_blank" rel="noopener noreferrer" className={btn}>🚗 Chamar Uber</a>}
      <a href={route} target="_blank" rel="noopener noreferrer" className={btn}>🗺️ Rota</a>
      <a href={whatsapp} target="_blank" rel="noopener noreferrer" className={btn}>💬 Avisar no WhatsApp</a>
      <a href={food} target="_blank" rel="noopener noreferrer" className={btn}>🍽️ {like ? like : "Comer"} por perto</a>
    </div>
  );
}
