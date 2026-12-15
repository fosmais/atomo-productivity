"use client";

import { T, useT } from "@/components/i18n";
import Link from "next/link";
import { useState } from "react";
import { saveCloudEvent } from "@/lib/event-cloud";
import { saveCloudPlan } from "@/lib/plan-cloud";
import { tripCalendar, type Trip } from "@/lib/concierge/trip";
import AddToPhone from "@/components/add-to-phone";

const ICON = { transport: "🧭", hotel: "🏨", events: "🎟️", weather: "🌦️" } as const;
const TRANSPORT = { aviao: "✈️ avião", onibus: "🚌 ônibus", carro: "🚗 carro" } as const;
const day = (d: string) => new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo", weekday: "short", day: "2-digit", month: "2-digit" }).format(new Date(`${d}T12:00:00-03:00`));
const minusDay = (d: string) => new Date(Date.parse(`${d}T12:00:00-03:00`) - 86_400_000 - 3 * 3_600_000).toISOString().slice(0, 10);

/** Complete trip from the Concierge: links, day-by-day itinerary, one-tap agenda and packing checklist. Nothing is booked. */
export default function TripCard({ trip, compact = false }: { trip: Trip; compact?: boolean }) {
  const tx = useT();
  const [open, setOpen] = useState(0);
  const [agenda, setAgenda] = useState<"idle" | "saving" | "done" | string>("idle");
  const [agendaCount, setAgendaCount] = useState(0);
  const [savedEvents, setSavedEvents] = useState<ReturnType<typeof tripCalendar>>([]);
  const [packing, setPacking] = useState<"idle" | "saving" | "done" | string>("idle");

  async function addAgenda() {
    setAgenda("saving");
    const events = tripCalendar(trip, Date.now());
    if (!events.length) { setAgenda("As datas da viagem já passaram."); return; }
    let ok = 0;
    const done: typeof events = [];
    for (const ev of events) {
      try { await saveCloudEvent({ title: ev.title, startsAt: ev.startsAt, endsAt: ev.endsAt, location: ev.location ?? undefined, notes: "Roteiro criado pela MIKA (Resolve)", eventType: "appointment", category: "personal" }); ok++; done.push(ev); }
      catch (e) { if (ok === 0) { setAgenda(e instanceof Error ? e.message : "Não foi possível adicionar."); return; } }
    }
    setAgendaCount(ok); setSavedEvents(done); setAgenda("done");
    window.dispatchEvent(new CustomEvent("myryra:celebrate", { detail: "trip" }));
  }
  async function addPacking() {
    setPacking("saving");
    try {
      await saveCloudPlan(`Mala — ${trip.destination}`.slice(0, 80), trip.packing.map(title => ({ id: crypto.randomUUID(), title, priority: "Normal" as const, dueDate: minusDay(trip.startDate), completed: false })));
      window.dispatchEvent(new Event("myryra:tasks-updated"));
      setPacking("done");
    } catch (e) { setPacking(e instanceof Error ? e.message : "Não foi possível criar a lista."); }
  }

  return (
    <section aria-label={`Viagem para ${trip.destination}`} className="rounded-2xl border border-sky-300/40 bg-sky-400/[0.06] p-4">
      <p className="text-xs uppercase tracking-[.15em] text-sky-200"><T>{"Sua viagem"}</T></p>
      <h3 className="mt-0.5 text-lg font-bold">{trip.destination}</h3>
      <p className="text-xs text-slate-300">
        {day(trip.startDate)}{trip.endDate !== trip.startDate ? ` → ${day(trip.endDate)}` : ""}
        {trip.nights > 0 && ` · ${trip.nights} noite${trip.nights > 1 ? "s" : ""}`}
        {` · ${trip.travelers} pessoa${trip.travelers > 1 ? "s" : ""}`}
        {trip.transport && ` · ${TRANSPORT[trip.transport]}`}{trip.origin ? ` saindo de ${trip.origin}` : ""}
      </p>

      <div className="-mx-1 mt-3 flex gap-2 overflow-x-auto px-1 pb-1">
        {trip.links.map(l => <a key={l.kind} href={l.href} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-full border border-white/15 bg-white/[0.05] px-3.5 text-xs font-semibold hover:bg-white/10"><span aria-hidden="true">{ICON[l.kind]}</span>{l.label}</a>)}
      </div>

      {trip.days.length > 0 && (
        <div className="mt-3">
          <div role="tablist" aria-label={tx("Roteiro por dia")} className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1">
            {trip.days.map((d, i) => <button key={d.date} role="tab" aria-selected={open === i} type="button" onClick={() => setOpen(i)} className={`min-h-9 shrink-0 rounded-lg px-3 text-xs font-semibold ${open === i ? "bg-sky-500 text-sky-950" : "border border-white/15 text-slate-200 hover:bg-white/10"}`}>Dia {i + 1} · {day(d.date)}</button>)}
          </div>
          {trip.days[open] && (
            <div role="tabpanel" className={`mt-2 rounded-xl border border-white/10 bg-[#0b1124] ${compact ? "p-2.5" : "p-3"}`}>
              <p className="text-sm font-semibold">{trip.days[open].title}</p>
              {trip.days[open].items.length === 0 ? <p className="mt-1 text-xs text-slate-400"><T>{"Dia livre para descansar e se deslocar."}</T></p> : (
                <ol className="mt-2 space-y-2">
                  {trip.days[open].items.map((it, k) => (
                    <li key={k} className="flex items-start gap-2 text-sm">
                      <span className="w-11 shrink-0 pt-0.5 text-xs tabular-nums text-sky-200">{it.time ?? "—"}</span>
                      <span className="min-w-0 flex-1">{it.title}{it.place && it.place !== it.title && <span className="block text-xs text-slate-400">{it.place}</span>}</span>
                      {it.mapsUrl && <a href={it.mapsUrl} target="_blank" rel="noopener noreferrer" aria-label={`Ver ${it.place} no mapa`} className="grid min-h-9 min-w-9 shrink-0 place-items-center rounded-lg border border-white/15 hover:bg-white/10">🗺️</a>}
                    </li>
                  ))}
                </ol>
              )}
            </div>
          )}
        </div>
      )}

      {trip.packing.length > 0 && (
        <details className="mt-3 rounded-xl border border-white/10 bg-[#0b1124] p-3">
          <summary className="cursor-pointer text-sm font-semibold">🧳 Checklist da mala ({trip.packing.length})</summary>
          <ul className="mt-2 grid grid-cols-2 gap-x-3 gap-y-1 text-xs text-slate-200">{trip.packing.map(p => <li key={p}>• {p}</li>)}</ul>
        </details>
      )}

      <div className="mt-3 grid gap-2 sm:grid-cols-2">
        {agenda === "done"
          ? <p className="rounded-xl bg-emerald-500/20 p-3 text-center text-xs text-emerald-100">{agendaCount} item{agendaCount > 1 ? "s" : ""} na agenda ✓ <Link href="/dashboard#vyra-calendar" className="underline"><T>{"Ver na agenda"}</T></Link></p>
          : <button type="button" disabled={agenda === "saving"} onClick={() => void addAgenda()} className="min-h-12 rounded-xl bg-emerald-500 text-sm font-semibold text-emerald-950 disabled:opacity-50"><T>{agenda === "saving" ? "Agendando..." : "📅 Colocar viagem na agenda"}</T></button>}
        {trip.packing.length > 0 && (packing === "done"
          ? <p className="rounded-xl bg-emerald-500/20 p-3 text-center text-xs text-emerald-100"><T>{"Mala em Organiza → Tarefas ✓"}</T> <Link href="/dashboard" className="underline"><T>{"Abrir"}</T></Link></p>
          : <button type="button" disabled={packing === "saving"} onClick={() => void addPacking()} className="min-h-12 rounded-xl border border-white/15 text-sm font-semibold hover:bg-white/10 disabled:opacity-50"><T>{packing === "saving" ? "Criando..." : "🧳 Criar checklist da mala"}</T></button>)}
      </div>
      {agenda === "done" && <AddToPhone events={savedEvents} />}
      {agenda !== "idle" && agenda !== "saving" && agenda !== "done" && <p role="alert" className="mt-2 text-xs text-rose-200">{agenda}</p>}
      {packing !== "idle" && packing !== "saving" && packing !== "done" && <p role="alert" className="mt-2 text-xs text-rose-200">{packing}</p>}
      <p className="mt-2 text-[11px] text-slate-500"><T>{"Roteiro sugerido pela MIKA. Confira horários e funcionamento antes de ir."}</T></p>
    </section>
  );
}
