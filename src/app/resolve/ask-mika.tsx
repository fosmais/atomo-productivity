"use client";

import { T, useT } from "@/components/i18n";
import Link from "next/link";
import { useEffect, useState } from "react";
import { saveCloudEvent } from "@/lib/event-cloud";
import type { Trip } from "@/lib/concierge/trip";
import TripCard from "./trip-card";
import AddToPhone from "@/components/add-to-phone";

type Place = { name: string; address: string | null; rating: number | null; ratings: number | null; openNow: boolean | null; price: 1 | 2 | 3 | 4 | null; mapsUrl: string; phone: string | null; website: string | null; uberUrl: string; distanceKm?: number | null };
type Action =
  | { kind: "restaurants" | "hotel" | "route" | "uber" | "whatsapp" | "search"; label: string; href: string; places?: Place[] }
  | { kind: "calendar"; label: string; event: { title: string; startsAt: string; endsAt: string; location: string | null } };
type Plan = { summary: string; steps: string[]; actions: Action[]; trip?: Trip | null };
type LinkAction = Exclude<Action, { kind: "calendar" }>;

const ICON: Record<Action["kind"], string> = { restaurants: "🍽️", hotel: "🏨", route: "🗺️", uber: "🚗", whatsapp: "💬", search: "🔎", calendar: "📅" };
const EXAMPLES = ["Jantar sexta às 20h, algo italiano perto de casa", "Viagem ao Rio no próximo fim de semana, eu e minha esposa", "Marcar dentista terça às 15h e chegar no horário", "Convidar amigos para um churrasco no domingo"];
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
export default function AskMika({ initial = "", compact = false, autoAsk = false }: { initial?: string; compact?: boolean; autoAsk?: boolean }) {
  const tx = useT();
  const [text, setText] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [plan, setPlan] = useState<Plan | null>(null);
  const [saved, setSaved] = useState<Record<string, "saving" | "done" | string>>({});
  const [chosen, setChosen] = useState<{ a: number; p: number } | null>(null);
  const [locationOn, setLocationOn] = useState(false);
  const [locationNote, setLocationNote] = useState("");
  useEffect(() => {
    let alive = true;
    let on = false;
    try { on = localStorage.getItem("myryra_use_location") === "1"; } catch { /* ignore */ }
    queueMicrotask(() => { if (alive) setLocationOn(on); });
    return () => { alive = false; };
  }, []);
  const [autoDone, setAutoDone] = useState(false);
  useEffect(() => {
    if (!autoAsk || autoDone || initial.trim().length < 4) return;
    let on = false;
    try { on = localStorage.getItem("myryra_use_location") === "1"; } catch { /* ignore */ }
    queueMicrotask(() => { setAutoDone(true); void ask(initial, on); });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoAsk, autoDone, initial]);
  function toggleLocation() {
    const next = !locationOn;
    setLocationOn(next); setLocationNote("");
    try { localStorage.setItem("myryra_use_location", next ? "1" : "0"); } catch { /* ignore */ }
    if (next) void currentPosition().then(p => { if (!p) { setLocationOn(false); setLocationNote("Não consegui acessar sua localização. Libere a permissão no navegador ou cadastre seu endereço em Meus gostos."); } });
  }

  async function ask(request: string, useLoc: boolean = locationOn) {
    const value = request.trim();
    if (value.length < 4 || busy) return;
    setBusy(true); setError(""); setPlan(null); setSaved({}); setChosen(null);
    try {
      const here = useLoc ? await currentPosition() : null;
      const r = await fetch("/api/mika/concierge-plan", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ request: value, ...(here ?? {}) }) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) { setError(j.error || "A MIKA não conseguiu agora."); return; }
      setPlan(j);
    } catch { setError("A MIKA não conseguiu agora. Tente de novo."); } finally { setBusy(false); }
  }
  async function addToAgenda(i: number | string, ev: { title: string; startsAt: string; endsAt: string; location: string | null }) {
    setSaved(s => ({ ...s, [i]: "saving" }));
    try {
      await saveCloudEvent({ title: ev.title, startsAt: ev.startsAt, endsAt: ev.endsAt, location: ev.location ?? undefined, notes: "Criado pela MIKA (Resolve)", eventType: "appointment", category: "personal" });
      setSaved(s => ({ ...s, [i]: "done" }));
    } catch (e) { setSaved(s => ({ ...s, [i]: e instanceof Error ? e.message : "Não foi possível adicionar." })); }
  }

  const calendar = plan?.actions.find((a): a is Extract<Action, { kind: "calendar" }> => a.kind === "calendar") ?? null;
  return (
    <section aria-labelledby="ask-mika-title" className={compact ? "rounded-2xl border border-violet-400/30 bg-[#0b1124] p-3" : "rounded-2xl border border-violet-400/40 bg-gradient-to-br from-violet-950/60 to-[#0b1124] p-5"}>
      {compact ? <p id="ask-mika-title" className="text-xs font-semibold uppercase tracking-wider text-violet-200">⚡ Resolve · {busy ? "preparando..." : "seu plano"}</p> : <>
      <h2 id="ask-mika-title" className="text-lg font-bold"><T>{"✦ Peça à MIKA"}</T></h2>
      <p className="mt-1 text-sm text-slate-300"><T>{"Diga o que precisa resolver. A MIKA monta o plano com seus gostos e deixa tudo a um toque: restaurantes, hotel, Uber, mensagem e agenda."}</T></p>
      <form onSubmit={e => { e.preventDefault(); void ask(text); }} className="mt-3 space-y-2">
        <textarea value={text} onChange={e => setText(e.target.value)} maxLength={500} rows={2} aria-label={tx("O que você precisa resolver?")} placeholder={tx("Ex.: jantar sexta às 20h com minha esposa, algo italiano perto de casa")}
          className="w-full rounded-xl border border-white/15 bg-slate-950 p-3 text-sm text-white placeholder:text-slate-500" />
        <div className="flex flex-wrap items-center gap-2">
          <button type="submit" disabled={busy || text.trim().length < 4} className="min-h-11 rounded-xl bg-violet-600 px-5 text-sm font-semibold hover:bg-violet-500 disabled:opacity-40"><T>{busy ? "Preparando..." : "Resolver"}</T></button>
          <button type="button" onClick={toggleLocation} aria-pressed={locationOn} className={`min-h-11 rounded-xl border px-3 text-xs font-semibold ${locationOn ? "border-emerald-400/60 bg-emerald-500/10 text-emerald-100" : "border-white/15 text-slate-200 hover:bg-white/10"}`}>📍 {locationOn ? "Usando sua localização" : "Usar minha localização"}</button>
          {!plan && !busy && EXAMPLES.slice(0, 3).map(x => <button key={x} type="button" onClick={() => { setText(x); void ask(x); }} className="rounded-full border border-white/15 px-3 py-1.5 text-xs text-slate-200 hover:bg-white/10">{x}</button>)}
        </div>
      </form>
      </>}
      {locationNote && <p role="status" className="mt-2 text-xs text-amber-200">{locationNote} <Link href="/meus-gostos" className="underline"><T>{"Meus gostos"}</T></Link></p>}
      {error && <p role="alert" className="mt-3 text-sm text-rose-200">{error}{/limite|interações/i.test(error) && <> <Link href="/planos" className="underline"><T>{"Ver planos"}</T></Link></>}</p>}
      {plan && (() => {
        const quick = plan.actions.map((a, i) => ({ a, i })).filter((x): x is { a: LinkAction; i: number } => x.a.kind !== "calendar" && !("places" in x.a && x.a.places?.length));
        const groups = plan.actions.map((a, i) => ({ a, i })).filter((x): x is { a: LinkAction; i: number } => x.a.kind !== "calendar" && "places" in x.a && Boolean(x.a.places?.length));
        const whats = plan.actions.find((a): a is LinkAction => a.kind === "whatsapp");
        const pick = chosen ? (plan.actions[chosen.a] as LinkAction).places?.[chosen.p] ?? null : null;
        const inviteHref = (place: Place) => {
          let base = "";
          try { base = whats ? new URL(whats.href).searchParams.get("text") ?? "" : ""; } catch { base = ""; }
          const when2 = calendar ? ` ${when(calendar.event.startsAt)}` : "";
          const text = `${base || `Topa ir comigo ao ${place.name}${when2}?`}\n📍 ${place.name}${place.address ? ` — ${place.address}` : ""}\n${place.mapsUrl}`;
          return `https://wa.me/?text=${encodeURIComponent(text)}`;
        };
        const chip = "inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-full border border-white/15 bg-white/[0.05] px-3.5 text-xs font-semibold hover:bg-white/10";
        return (
          <div className="mt-4 space-y-4" aria-live="polite">
            <p className="text-sm leading-relaxed text-slate-100">{plan.summary}</p>

            {plan.trip && <TripCard trip={plan.trip} compact={compact} />}

            {quick.length > 0 && (
              <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1">
                {quick.map(({ a, i }) => <a key={i} href={a.href} target="_blank" rel="noopener noreferrer" className={chip}><span aria-hidden="true">{ICON[a.kind]}</span>{a.label}</a>)}
              </div>
            )}

            {groups.map(({ a, i }) => (
              <section key={i} aria-label={a.label}>
                <div className="mb-2 flex items-baseline justify-between gap-2">
                  <h3 className="text-sm font-semibold">{ICON[a.kind]} {a.label}</h3>
                  <a href={a.href} target="_blank" rel="noopener noreferrer" className="shrink-0 text-xs text-violet-200 underline"><T>{"Ver todos no mapa"}</T></a>
                </div>
                <div className={`${compact ? "-mx-3 px-3" : "-mx-5 px-5"} flex snap-x snap-mandatory gap-3 overflow-x-auto pb-2`}>
                  {a.places!.map((p, idx) => {
                    const on = chosen?.a === i && chosen?.p === idx;
                    return (
                      <article key={p.mapsUrl} className={`flex ${compact ? "w-56" : "w-64"} shrink-0 snap-start flex-col rounded-2xl border p-3 ${on ? "border-emerald-400 bg-emerald-500/10" : "border-white/10 bg-[#0b1124]"}`}>
                        <h4 className="line-clamp-2 min-h-10 text-sm font-semibold leading-5">{p.name}</h4>
                        <p className="mt-1 text-xs text-slate-300">
                          {p.rating !== null && <span className="text-amber-200">★ {p.rating.toFixed(1)}</span>}{p.ratings ? <span className="text-slate-400"> ({p.ratings})</span> : null}
                          {p.price && <> · {"$".repeat(p.price)}</>}
                          {p.distanceKm != null && <> · {p.distanceKm < 1 ? `${Math.round(p.distanceKm * 1000)} m` : `${p.distanceKm.toFixed(1).replace(".", ",")} km`}</>}
                        </p>
                        {p.openNow !== null && <p className={`mt-0.5 text-xs ${p.openNow ? "text-emerald-300" : "text-rose-300"}`}><T>{p.openNow ? "Aberto agora" : "Fechado agora"}</T></p>}
                        {p.address && <p className="mt-1 truncate text-[11px] text-slate-500">{p.address}</p>}
                        <div className="mt-auto flex items-center gap-2 pt-3">
                          <button type="button" onClick={() => setChosen(on ? null : { a: i, p: idx })} aria-pressed={on} className={`min-h-10 flex-1 rounded-xl text-xs font-semibold ${on ? "bg-emerald-500 text-emerald-950" : "bg-violet-600 text-white hover:bg-violet-500"}`}><T>{on ? "✓ Escolhido" : "Escolher"}</T></button>
                          <a href={p.mapsUrl} target="_blank" rel="noopener noreferrer" aria-label={`Ver ${p.name} no mapa`} className="grid min-h-10 min-w-10 place-items-center rounded-xl border border-white/15 hover:bg-white/10">🗺️</a>
                          {p.phone && <a href={`tel:${p.phone.replace(/[^\d+]/g, "")}`} aria-label={`Ligar para ${p.name}`} className="grid min-h-10 min-w-10 place-items-center rounded-xl border border-white/15 hover:bg-white/10">📞</a>}
                        </div>
                      </article>
                    );
                  })}
                </div>
                <p className="text-[11px] text-slate-500"><T>{"Lugares e avaliações: Google Maps"}</T></p>
              </section>
            ))}

            {pick && (
              <section aria-label={tx("Sua escolha")} className="rounded-2xl border border-emerald-400/50 bg-emerald-500/[0.08] p-4">
                <p className="text-xs uppercase tracking-[.15em] text-emerald-200"><T>{"Sua escolha"}</T></p>
                <h3 className="mt-0.5 font-semibold">{pick.name}</h3>
                {calendar && <p className="text-xs text-slate-300">{when(calendar.event.startsAt)}</p>}
                <div className="mt-3 grid grid-cols-2 gap-2 text-sm font-semibold">
                  {calendar && (saved.pick === "done"
                    ? <p className="col-span-2 rounded-xl bg-emerald-500/20 p-3 text-center text-xs text-emerald-100"><T>{"Na agenda ✓ Ele aparece em Organiza → Agenda, e no dia a MIKA avisa a hora de sair."}</T> <Link href="/dashboard#vyra-calendar" className="underline"><T>{"Ver na agenda"}</T></Link></p>
                    : <button type="button" disabled={saved.pick === "saving"} onClick={() => void addToAgenda("pick", { ...calendar.event, title: `${calendar.event.title} — ${pick.name}`.slice(0, 120), location: pick.address ?? pick.name })} className="col-span-2 min-h-12 rounded-xl bg-emerald-500 text-emerald-950 disabled:opacity-50"><T>{saved.pick === "saving" ? "Agendando..." : "📅 Agendar aqui"}</T></button>)}
                  <a href={pick.uberUrl} target="_blank" rel="noopener noreferrer" className="grid min-h-12 place-items-center rounded-xl border border-white/15 hover:bg-white/10"><T>{"🚗 Uber"}</T></a>
                  {pick.phone ? <a href={`tel:${pick.phone.replace(/[^\d+]/g, "")}`} className="grid min-h-12 place-items-center rounded-xl border border-white/15 hover:bg-white/10"><T>{"📞 Reservar"}</T></a>
                    : <a href={pick.mapsUrl} target="_blank" rel="noopener noreferrer" className="grid min-h-12 place-items-center rounded-xl border border-white/15 hover:bg-white/10"><T>{"🗺️ Mapa"}</T></a>}
                  <a href={inviteHref(pick)} target="_blank" rel="noopener noreferrer" className="grid min-h-12 place-items-center rounded-xl border border-white/15 hover:bg-white/10"><T>{"💬 Convidar"}</T></a>
                  {pick.website ? <a href={pick.website} target="_blank" rel="noopener noreferrer" className="grid min-h-12 place-items-center rounded-xl border border-white/15 hover:bg-white/10"><T>{"🌐 Site"}</T></a>
                    : <a href={pick.mapsUrl} target="_blank" rel="noopener noreferrer" className="grid min-h-12 place-items-center rounded-xl border border-white/15 hover:bg-white/10"><T>{"🗺️ Mapa"}</T></a>}
                </div>
                {saved.pick && saved.pick !== "done" && saved.pick !== "saving" && <p role="alert" className="mt-2 text-xs text-rose-200">{saved.pick}</p>}
                {saved.pick === "done" && calendar && <AddToPhone events={[{ ...calendar.event, title: `${calendar.event.title} — ${pick.name}`.slice(0, 120), location: pick.address ?? pick.name }]} />}
              </section>
            )}

            {calendar && !groups.length && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-emerald-400/40 bg-emerald-500/[0.07] p-3">
                <div><p className="text-sm font-semibold">📅 {calendar.event.title}</p><p className="text-xs text-slate-300">{when(calendar.event.startsAt)}{calendar.event.location ? ` · ${calendar.event.location}` : ""}</p></div>
                {saved.cal === "done" ? <p className="text-xs text-emerald-200"><T>{"Na agenda ✓"}</T> <Link href="/dashboard#vyra-calendar" className="underline"><T>{"Ver na agenda"}</T></Link></p>
                  : <button type="button" disabled={saved.cal === "saving"} onClick={() => void addToAgenda("cal", calendar.event)} className="min-h-10 rounded-xl bg-emerald-500 px-4 text-xs font-semibold text-emerald-950 disabled:opacity-50"><T>{saved.cal === "saving" ? "Adicionando..." : "Adicionar à agenda"}</T></button>}
                {saved.cal === "done" && <div className="w-full"><AddToPhone events={[calendar.event]} /></div>}
              </div>
            )}
            {calendar && groups.length > 0 && !pick && <p className="text-xs text-slate-400">Escolha um lugar para agendar {when(calendar.event.startsAt)} com o endereço certo.</p>}

            <p className="text-[11px] text-slate-500"><T>{"A MIKA prepara e você confirma. Nada é reservado ou pago automaticamente."}</T></p>
          </div>
        );
      })()}
    </section>
  );
}
