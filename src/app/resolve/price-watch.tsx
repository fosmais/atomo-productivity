"use client";

import { T, useT } from "@/components/i18n";
import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { brl, parseCents } from "@/lib/money/parse-cents";
import { flightsUrl, priceSummary, type PriceCheck } from "@/lib/travel/price-watch";

type Watch = { id: string; origin: string; destination: string; travel_month: string | null; target_cents: number; checks: PriceCheck[] };

/**
 * Preço-alvo da viagem: the person sets a target, checks Google Voos (prefilled link), logs the
 * price and sees the trend; the MIKA reminds them every Wednesday. No price is fetched automatically.
 */
export default function PriceWatchCard() {
  const tx = useT();
  const [watches, setWatches] = useState<Watch[] | null>(null);
  const [form, setForm] = useState({ origin: "", destination: "", month: "", target: "" });
  const [creating, setCreating] = useState(false);
  const [seen, setSeen] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function load() {
    const client = createClient();
    const { data, error: e } = await client.from("myryra_price_watches").select("id,origin,destination,travel_month,target_cents,myryra_price_checks(price_cents,seen_at)").is("archived_at", null).order("created_at", { ascending: false }).limit(5);
    if (e) { setWatches([]); return; }
    setWatches((data ?? []).map(w => ({ ...w, target_cents: Number(w.target_cents), checks: ((w as unknown as { myryra_price_checks?: PriceCheck[] }).myryra_price_checks ?? []).map(c => ({ ...c, price_cents: Number(c.price_cents) })) })) as Watch[]);
  }
  useEffect(() => {
    let alive = true;
    void (async () => { if (alive) await load(); })();
    return () => { alive = false; };
  }, []);

  async function create() {
    const target = parseCents(form.target);
    if (form.origin.trim().length < 2 || form.destination.trim().length < 2 || !target) { setError("Informe origem, destino e o preço que você quer pagar."); return; }
    setBusy(true); setError("");
    const { error: e } = await createClient().from("myryra_price_watches").insert({ origin: form.origin.trim().slice(0, 60), destination: form.destination.trim().slice(0, 60), travel_month: form.month || null, target_cents: target });
    setBusy(false);
    if (e) { setError("Não foi possível salvar agora."); return; }
    setForm({ origin: "", destination: "", month: "", target: "" }); setCreating(false); await load();
  }
  async function logPrice(w: Watch) {
    const price = parseCents(seen[w.id] ?? "");
    if (!price) { setError("Digite o preço que você viu, por exemplo 3.890."); return; }
    setBusy(true); setError("");
    const { error: e } = await createClient().from("myryra_price_checks").insert({ watch_id: w.id, price_cents: price });
    setBusy(false);
    if (e) { setError("Não foi possível salvar agora."); return; }
    setSeen(s => ({ ...s, [w.id]: "" })); await load();
    if (price <= w.target_cents) window.dispatchEvent(new CustomEvent("myryra:celebrate", { detail: { reason: "price" } }));
  }
  async function archive(w: Watch) {
    await createClient().from("myryra_price_watches").update({ archived_at: new Date().toISOString() }).eq("id", w.id);
    await load();
  }

  if (watches === null) return null;
  const field = "h-10 w-full rounded-lg border border-white/15 bg-white/[0.05] px-3 text-sm text-white placeholder:text-slate-500";
  return (
    <section aria-labelledby="preco-title" className="scroll-mt-24 rounded-2xl border border-sky-300/25 bg-sky-500/[0.06] p-4">
      <h2 id="preco-title" className="font-bold"><T>{"✈️ Preço-alvo da passagem"}</T></h2>
      <p className="mt-1 text-xs text-slate-300">Defina quanto quer pagar. Toda quarta a MIKA lembra de conferir; você anota o preço e vê se baixou.</p>
      {watches.map(w => {
        const s = priceSummary(w.target_cents, w.checks);
        return (
          <div key={w.id} className="mt-3 rounded-xl border border-white/10 bg-white/[0.04] p-3 text-sm">
            <div className="flex items-start justify-between gap-2">
              <p className="font-semibold">{w.origin} → {w.destination}</p>
              <button type="button" onClick={() => void archive(w)} aria-label={`Encerrar ${w.origin} para ${w.destination}`} className="text-xs text-slate-400 hover:text-white"><T>{"Encerrar"}</T></button>
            </div>
            <p className="mt-1 text-xs text-slate-300">Meta: {brl(w.target_cents)}{s.last !== null ? ` · Último: ${brl(s.last)}` : ""}{s.lowest !== null ? ` · Menor: ${brl(s.lowest)}` : ""}{s.trend === "down" ? " · ↓ caiu" : s.trend === "up" ? " · ↑ subiu" : ""}</p>
            {s.belowTarget && <p className="mt-1 text-xs font-semibold text-emerald-200"><T>{"🎉 Está dentro da sua meta! Bom momento para comprar."}</T></p>}
            <a href={flightsUrl(w.origin, w.destination, w.travel_month)} target="_blank" rel="noopener noreferrer" className="mt-2 inline-block text-xs text-sky-200 underline"><T>{"Ver preços no Google Voos ↗"}</T></a>
            <div className="mt-2 flex gap-2">
              <input value={seen[w.id] ?? ""} onChange={e => setSeen(x => ({ ...x, [w.id]: e.target.value }))} inputMode="decimal" placeholder={tx("Preço que vi hoje")} aria-label={`Preço visto para ${w.destination}`} className={field} />
              <button type="button" disabled={busy} onClick={() => void logPrice(w)} className="h-10 rounded-lg bg-sky-600 px-3 text-sm font-semibold disabled:opacity-50"><T>{"Anotar"}</T></button>
            </div>
          </div>
        );
      })}
      {creating || watches.length === 0 ? (
        <div className="mt-3 grid grid-cols-2 gap-2">
          <input value={form.origin} onChange={e => setForm(f => ({ ...f, origin: e.target.value }))} placeholder={tx("De (ex.: São Paulo)")} aria-label="Origem" className={field} />
          <input value={form.destination} onChange={e => setForm(f => ({ ...f, destination: e.target.value }))} placeholder={tx("Para (ex.: Lisboa)")} aria-label="Destino" className={field} />
          <input type="month" value={form.month} onChange={e => setForm(f => ({ ...f, month: e.target.value }))} aria-label={tx("Mês da viagem (opcional)")} className={field} />
          <input value={form.target} onChange={e => setForm(f => ({ ...f, target: e.target.value }))} inputMode="decimal" placeholder={tx("Quero pagar até (R$)")} aria-label={tx("Preço-alvo")} className={field} />
          <button type="button" disabled={busy} onClick={() => void create()} className="col-span-2 h-10 rounded-lg bg-sky-600 text-sm font-semibold disabled:opacity-50"><T>{"Acompanhar este preço"}</T></button>
        </div>
      ) : watches.length < 5 && <button type="button" onClick={() => setCreating(true)} className="mt-3 text-xs text-sky-200 underline"><T>{"+ acompanhar outra viagem"}</T></button>}
      {error && <p role="alert" className="mt-2 text-xs text-rose-200"><T>{error}</T></p>}
      <p className="mt-2 text-[11px] text-slate-500"><T>{"A MYRYRA não busca preços sozinha: você confere e anota. Assim nada é cobrado e nenhum dado é enviado a terceiros."}</T></p>
    </section>
  );
}
