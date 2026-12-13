"use client";

import { useEffect, useState } from "react";
import { isAndroidAppClient } from "@/lib/android-app";
import { FreePlanAction } from "./subscription-panel";

type Plan = { id: "free" | "pro" | "premium"; name: string; monthlyPriceCents: number; yearlyPriceCents: number; aiMessagesPerDay: number };
type Details = Record<Plan["id"], { tagline: string; highlights: readonly string[] }>;

const money = (cents: number) => new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(cents / 100);
const field = "h-11 w-full rounded-xl border border-white/15 bg-white/[0.04] px-3 text-base text-white outline-none focus:border-violet-400";

export default function PricingCards({ plans, details, checkoutOpen: checkoutEnabled }: { plans: Plan[]; details: Details; checkoutOpen: boolean }) {
  // Inside the Android app, purchases follow Google Play rules: no checkout until Play billing is integrated.
  const [inAndroidApp, setInAndroidApp] = useState(false);
  useEffect(() => { let alive = true; queueMicrotask(() => { if (alive) setInAndroidApp(isAndroidAppClient()); }); return () => { alive = false; }; }, []);
  const checkoutOpen = checkoutEnabled && !inAndroidApp;
  // Current paid plan (if any): show it instead of an "Assinar" button that would confuse a paying customer.
  const [currentPlan, setCurrentPlan] = useState<Plan["id"] | null>(null);
  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/billing/subscription", { cache: "no-store", signal: controller.signal })
      .then(r => r.ok ? r.json() : null)
      .then(j => {
        const sub = j?.subscription;
        if (sub && (sub.status === "active" || sub.status === "trialing") && (sub.planId === "pro" || sub.planId === "premium")) setCurrentPlan(sub.planId);
      })
      .catch(() => undefined);
    return () => controller.abort();
  }, []);
  // 7-day free trial (card on the Asaas page, first charge on the 8th day), when offered to this person.
  const [trial, setTrial] = useState<{ eligible: boolean; chargeOn?: string } | null>(null);
  const [trialMode, setTrialMode] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    const back = new URLSearchParams(window.location.search).get("teste") === "ok";
    (back ? fetch("/api/billing/trial/sync", { method: "POST", signal: controller.signal }).catch(() => null) : Promise.resolve(null))
      .then(() => fetch("/api/billing/trial", { cache: "no-store", signal: controller.signal }))
      .then(r => r.ok ? r.json() : null)
      .then(j => { if (j) setTrial({ eligible: Boolean(j.eligible), chargeOn: typeof j.chargeOnIfStartedToday === "string" ? j.chargeOnIfStartedToday : undefined }); })
      .catch(() => undefined);
    return () => controller.abort();
  }, []);
  const [cycle, setCycle] = useState<"MONTHLY" | "YEARLY">("MONTHLY");
  const [selected, setSelected] = useState<Plan | null>(null);
  const [name, setName] = useState("");
  const [doc, setDoc] = useState("");
  const [renewal, setRenewal] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function pay() {
    if (!selected) return;
    setBusy(true); setError(null);
    try {
      const r = await fetch(trialMode ? "/api/billing/trial" : "/api/billing/checkout", { method: "POST", headers: { "Content-Type": "application/json" }, cache: "no-store",
        body: JSON.stringify(trialMode ? { plan: selected.id, cycle, name, cpfCnpj: doc, acceptsTrialTerms: renewal } : { plan: selected.id, cycle, name, cpfCnpj: doc, acceptsRenewal: renewal }) });
      const data = await r.json().catch(() => null);
      if (r.status === 401) { window.location.href = "/login?next=%2Fplanos"; return; }
      const url = trialMode ? data?.link : data?.invoiceUrl;
      if (!r.ok || typeof url !== "string") throw new Error(data?.error ?? "Não foi possível abrir o pagamento.");
      window.location.href = url;
    } catch (e) { setError(e instanceof Error ? e.message : "Não foi possível abrir o pagamento."); setBusy(false); }
  }

  return (
    <>
      <div className="mt-10 flex justify-center">
        <div role="radiogroup" aria-label="Período de cobrança" className="inline-flex rounded-xl bg-white/[0.05] p-1 text-sm font-semibold">
          {(["MONTHLY", "YEARLY"] as const).map(c => (
            <button key={c} type="button" role="radio" aria-checked={cycle === c} onClick={() => setCycle(c)} className={`h-10 rounded-lg px-5 transition ${cycle === c ? "bg-violet-600 text-white" : "text-slate-300 hover:text-white"}`}>
              {c === "MONTHLY" ? "Mensal" : <>Anual <span className="ml-1 rounded-full bg-emerald-400/20 px-2 py-0.5 text-[11px] text-emerald-200">2 meses grátis</span></>}
            </button>
          ))}
        </div>
      </div>

      <div id="planos" className="mt-8 grid gap-5 md:grid-cols-3">
        {plans.map(plan => {
          const featured = plan.id === "pro";
          const yearly = cycle === "YEARLY" && plan.id !== "free";
          const price = yearly ? plan.yearlyPriceCents : plan.monthlyPriceCents;
          return (
            <section key={plan.id} className={`relative flex flex-col rounded-3xl border p-7 ${featured ? "border-violet-400 bg-gradient-to-b from-violet-900/50 to-[#120a2e] shadow-2xl shadow-violet-900/40 md:-mt-3 md:pb-10" : "border-white/10 bg-white/[0.03]"}`}>
              {featured && <span className="absolute -top-3 left-1/2 -translate-x-1/2 rounded-full bg-violet-500 px-3 py-1 text-xs font-semibold">Mais escolhido</span>}
              <h2 className="text-xl font-semibold">{plan.name}</h2>
              <p className="mt-1 min-h-10 text-sm text-zinc-400">{details[plan.id].tagline}</p>
              <p className="mt-6"><span className="text-4xl font-bold">{money(price)}</span><span className="text-sm text-zinc-400"> {yearly ? "/ano" : "/mês"}</span></p>
              <p className="mt-1 min-h-4 text-xs text-emerald-200">{yearly ? `equivale a ${money(Math.round(price / 12))}/mês` : ""}</p>
              <p className="mt-1 text-xs text-violet-200">{plan.aiMessagesPerDay} interações com a MIKA por dia</p>
              <ul className="mt-6 flex-1 space-y-3 text-sm">
                {details[plan.id].highlights.map(item => <li key={item} className="flex gap-2"><span aria-hidden="true" className="text-emerald-300">✓</span><span className="text-zinc-200">{item}</span></li>)}
              </ul>
              {currentPlan === plan.id ? (
                <a href="#minha-assinatura" className="mt-8 block rounded-xl border border-emerald-400/60 bg-emerald-500/10 px-4 py-3 text-center text-sm font-semibold text-emerald-100">✓ Seu plano atual</a>
              ) : currentPlan && plan.id === "free" ? (
                <div className="mt-8 rounded-xl border border-white/10 px-4 py-3 text-center text-sm text-zinc-400">Incluído no seu plano</div>
              ) : currentPlan === "premium" && plan.id === "pro" ? (
                <div className="mt-8 rounded-xl border border-white/10 px-4 py-3 text-center text-sm text-zinc-400">Você já tem o Premium</div>
              ) : plan.id === "free" ? <FreePlanAction /> : checkoutOpen ? (
                <div className="mt-8 space-y-2">
                  {trial?.eligible && <button type="button" onClick={() => { setSelected(plan); setTrialMode(true); setRenewal(false); setError(null); }} className={`h-12 w-full rounded-xl text-sm font-semibold ${featured ? "bg-gradient-to-r from-violet-600 to-fuchsia-600" : "border border-violet-400/50 text-violet-100 hover:bg-violet-500/10"}`}>Testar 7 dias grátis</button>}
                  <button type="button" onClick={() => { setSelected(plan); setTrialMode(false); setRenewal(false); setError(null); }} className={trial?.eligible ? "h-10 w-full rounded-xl text-sm text-violet-200 underline-offset-2 hover:underline" : `h-12 w-full rounded-xl text-sm font-semibold ${featured ? "bg-gradient-to-r from-violet-600 to-fuchsia-600" : "border border-violet-400/50 text-violet-100 hover:bg-violet-500/10"}`}>{trial?.eligible ? `Assinar ${plan.name} agora` : `Assinar ${plan.name}`}</button>
                </div>
              ) : (
                <button type="button" disabled aria-label={`Assinatura ${plan.name} em breve`} className={`mt-8 h-12 w-full cursor-not-allowed rounded-xl text-sm font-semibold ${featured ? "bg-violet-500/40 text-white/80" : "border border-white/15 text-zinc-300"}`}>Em breve</button>
              )}
            </section>
          );
        })}
      </div>

      {selected && (
        <div role="dialog" aria-modal="true" aria-label={`Assinar ${selected.name}`} className="fixed inset-0 z-[60] flex items-end justify-center bg-black/70 p-4 backdrop-blur sm:items-center">
          <div className="w-full max-w-md rounded-3xl border border-violet-400/40 bg-[#120d26] p-6 text-white">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-xs uppercase tracking-wider text-violet-300">{trialMode ? "Teste grátis de 7 dias" : "Assinatura"}</p>
                <h3 className="text-xl font-semibold">{selected.name} {cycle === "YEARLY" ? "anual" : "mensal"}</h3>
                <p className="text-sm text-zinc-300">{money(cycle === "YEARLY" ? selected.yearlyPriceCents : selected.monthlyPriceCents)} {cycle === "YEARLY" ? "por ano" : "por mês"}</p>
              </div>
              <button type="button" onClick={() => setSelected(null)} aria-label="Fechar" className="rounded-lg px-2 py-1 text-zinc-300 hover:bg-white/10">✕</button>
            </div>
            <label className="mt-5 block text-sm">Nome completo<input className={field + " mt-1"} value={name} maxLength={120} autoComplete="name" onChange={e => setName(e.target.value)} /></label>
            <label className="mt-3 block text-sm">CPF ou CNPJ<input className={field + " mt-1"} value={doc} inputMode="numeric" maxLength={18} placeholder="Somente números" onChange={e => setDoc(e.target.value)} /></label>
            <p className="mt-1 text-xs text-zinc-400">Exigido para emitir a cobrança. Usado só para pagamento e nota fiscal.</p>
            <label className="mt-4 flex items-start gap-2 text-sm text-zinc-200"><input type="checkbox" checked={renewal} onChange={e => setRenewal(e.target.checked)} className="mt-1" />
              {trialMode
                ? <span>Entendo que uso o {selected.name} grátis por 7 dias e que, se eu não cancelar antes, a primeira cobrança de {money(cycle === "YEARLY" ? selected.yearlyPriceCents : selected.monthlyPriceCents)} será feita no cartão em {trial?.chargeOn ? trial.chargeOn.split("-").reverse().join("/") : "8 dias"}, renovando {cycle === "YEARLY" ? "a cada ano" : "a cada mês"} até eu cancelar.</span>
                : <span>Entendo que a assinatura renova automaticamente {cycle === "YEARLY" ? "a cada ano" : "a cada mês"} até eu cancelar, e que posso desistir em até 7 dias com reembolso integral.</span>}</label>
            {trialMode
              ? <p className="mt-4 rounded-xl bg-white/[0.05] p-3 text-xs text-zinc-300">🔒 Você cadastra o <strong>cartão de crédito</strong> na página segura do Asaas, e <strong>nada é cobrado hoje</strong>. Dois dias antes da primeira cobrança a MIKA te avisa. Para cancelar sem custo, é só ir em Planos antes da data.</p>
              : <p className="mt-4 rounded-xl bg-white/[0.05] p-3 text-xs text-zinc-300">🔒 O pagamento é feito na página segura do Asaas, com <strong>Pix, cartão ou boleto</strong>. A MYRYRA não recebe os dados do seu cartão. O plano é ativado assim que o pagamento é confirmado.</p>}
            {error && <p role="alert" className="mt-3 text-sm text-rose-300">{error}</p>}
            <button type="button" disabled={busy || name.trim().length < 3 || doc.replace(/\D/g, "").length < 11 || !renewal} onClick={() => void pay()} className="mt-5 h-12 w-full rounded-xl bg-gradient-to-r from-violet-600 to-fuchsia-600 font-semibold disabled:opacity-50">{busy ? "Abrindo pagamento..." : trialMode ? "Cadastrar cartão e começar o teste" : "Ir para o pagamento"}</button>
          </div>
        </div>
      )}
    </>
  );
}
