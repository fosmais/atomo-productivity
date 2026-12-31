"use client";

import { T, useT } from "@/components/i18n";
import { useEffect, useState } from "react";
import { isAndroidAppClient } from "@/lib/android-app";
import { FreePlanAction } from "./subscription-panel";

type Plan = { id: "free" | "pro" | "premium"; name: string; monthlyPriceCents: number; yearlyPriceCents: number; aiMessagesPerDay: number };
type Details = Record<Plan["id"], { tagline: string; highlights: readonly string[] }>;

const money = (cents: number, currency: "BRL" | "USD" = "BRL") =>
  new Intl.NumberFormat(currency === "USD" ? "en-US" : "pt-BR", { style: "currency", currency }).format(cents / 100);
const BR_ZONES = /^America\/(Sao_Paulo|Bahia|Fortaleza|Recife|Maceio|Belem|Manaus|Cuiaba|Campo_Grande|Porto_Velho|Boa_Vista|Rio_Branco|Noronha|Araguaina|Santarem|Eirunepe)$/;
type UsdPrices = Record<"pro" | "premium", Record<"MONTHLY" | "YEARLY", number>>;
type PaddleGlobal = { Environment: { set: (e: string) => void }; Initialize: (o: { token: string }) => void; Checkout: { open: (o: unknown) => void } };

/** Loads Paddle.js once (international checkout overlay). */
function loadPaddle(): Promise<PaddleGlobal> {
  const w = window as unknown as { Paddle?: PaddleGlobal };
  if (w.Paddle) return Promise.resolve(w.Paddle);
  return new Promise((resolve, reject) => {
    const el = document.createElement("script");
    el.src = "https://cdn.paddle.com/paddle/v2/paddle.js";
    el.async = true;
    el.onload = () => w.Paddle ? resolve(w.Paddle) : reject(new Error("Paddle indisponível."));
    el.onerror = () => reject(new Error("Não foi possível carregar o pagamento internacional."));
    document.head.appendChild(el);
  });
}
const field = "h-11 w-full rounded-xl border border-white/15 bg-white/[0.04] px-3 text-base text-white outline-none focus:border-violet-400";

export default function PricingCards({ plans, details, checkoutOpen: checkoutEnabled }: { plans: Plan[]; details: Details; checkoutOpen: boolean }) {
  const t = useT();
  // Inside the Android app, purchases follow Google Play rules: no checkout until Play billing is integrated.
  const [inAndroidApp, setInAndroidApp] = useState(false);
  useEffect(() => { let alive = true; queueMicrotask(() => { if (alive) setInAndroidApp(isAndroidAppClient()); }); return () => { alive = false; }; }, []);
  const checkoutOpen = checkoutEnabled && !inAndroidApp;
  // Current paid plan (if any): show it instead of an "Assinar" button that would confuse a paying customer.
  const [currentPlan, setCurrentPlan] = useState<Plan["id"] | null>(null);
  // Signed out (401) or missing the second step (403): ask to sign in BEFORE collecting name and CPF.
  const [needsLogin, setNeedsLogin] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/billing/subscription", { cache: "no-store", signal: controller.signal })
      .then(r => { if (r.status === 401 || r.status === 403) setNeedsLogin(true); return r.ok ? r.json() : null; })
      .then(j => {
        const sub = j?.subscription;
        if (sub && (sub.status === "active" || (sub.status === "trialing" && Date.parse(sub.currentPeriodEnd ?? "") > Date.now())) && (sub.planId === "pro" || sub.planId === "premium")) setCurrentPlan(sub.planId);
      })
      .catch(() => undefined);
    return () => controller.abort();
  }, []);
  // 7-day free trial (card on the Asaas page, first charge on the 8th day), when offered to this person.
  const [trial, setTrial] = useState<{ eligible: boolean; chargeOn?: string } | null>(null);
  const [trialMode, setTrialMode] = useState(false);
  const [trialNote, setTrialNote] = useState<"waiting" | "late" | null>(null);
  useEffect(() => {
    const controller = new AbortController();
    const back = new URLSearchParams(window.location.search).get("teste") === "ok";
    // Back from the Asaas page: the subscription can take a few seconds to exist there, so ask a few times.
    const confirmTrial = async () => {
      setTrialNote("waiting");
      for (let i = 0; i < 6 && !controller.signal.aborted; i++) {
        if (i) await new Promise(done => window.setTimeout(done, 4000));
        const r = await fetch("/api/billing/trial/sync", { method: "POST", signal: controller.signal }).then(x => x.ok ? x.json() : null).catch(() => null);
        if (r?.started) { window.location.replace("/planos#minha-assinatura"); return; }
      }
      if (!controller.signal.aborted) setTrialNote("late");
    };
    (back ? confirmTrial() : Promise.resolve())
      .then(() => fetch("/api/billing/trial", { cache: "no-store", signal: controller.signal }))
      .then(r => r.ok ? r.json() : null)
      .then(j => { if (j) setTrial({ eligible: Boolean(j.eligible), chargeOn: typeof j.chargeOnIfStartedToday === "string" ? j.chargeOnIfStartedToday : undefined }); })
      .catch(() => undefined);
    return () => controller.abort();
  }, []);
  const [cycle, setCycle] = useState<"MONTHLY" | "YEARLY">("MONTHLY");
  // International (USD, Paddle): offered when configured; default for English or outside Brazil.
  const [usd, setUsd] = useState<UsdPrices | null>(null);
  const [currency, setCurrency] = useState<"BRL" | "USD">("BRL");
  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/billing/paddle/config", { signal: controller.signal }).then(r => r.ok ? r.json() : null).then(j => {
      if (!j?.enabled || !j.usdCents) return;
      setUsd(j.usdCents as UsdPrices);
      const english = /(?:^|;\s*)myryra_lang=en/.test(document.cookie);
      let zone = ""; try { zone = Intl.DateTimeFormat().resolvedOptions().timeZone; } catch { /* keep BRL */ }
      if (english || (zone && !BR_ZONES.test(zone))) setCurrency("USD");
    }).catch(() => undefined);
    return () => controller.abort();
  }, []);
  const international = currency === "USD" && usd !== null && !inAndroidApp;

  async function payInternational(plan: Plan) {
    setBusy(true); setError(null);
    try {
      const r = await fetch("/api/billing/paddle/checkout", { method: "POST", headers: { "Content-Type": "application/json" }, cache: "no-store", body: JSON.stringify({ plan: plan.id, cycle }) });
      if (r.status === 401) { window.location.assign("/login?next=%2Fdashboard"); return; }
      const data = await r.json().catch(() => null);
      if (!r.ok || typeof data?.priceId !== "string" || typeof data?.token !== "string") throw new Error(data?.error ?? "Não foi possível abrir o pagamento.");
      const paddle = await loadPaddle();
      if (data.environment === "sandbox") paddle.Environment.set("sandbox");
      paddle.Initialize({ token: data.token });
      paddle.Checkout.open({
        items: [{ priceId: data.priceId, quantity: 1 }],
        ...(data.email ? { customer: { email: data.email } } : {}),
        customData: data.customData,
        settings: { displayMode: "overlay", theme: "dark", locale: /(?:^|;\s*)myryra_lang=en/.test(document.cookie) ? "en" : "pt", successUrl: `${window.location.origin}/planos?pagamento=internacional#minha-assinatura` },
      });
      setBusy(false);
    } catch (e) { setError(e instanceof Error ? e.message : "Não foi possível abrir o pagamento."); setBusy(false); }
  }
  const [selected, setSelected] = useState<Plan | null>(null);
  const [name, setName] = useState("");
  const [doc, setDoc] = useState("");
  const [renewal, setRenewal] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // If the browser does not leave for the Asaas page (popup/app restrictions), offer the link itself.
  const [payLink, setPayLink] = useState<string | null>(null);

  async function pay() {
    if (!selected) return;
    setBusy(true); setError(null); setPayLink(null);
    const ctrl = new AbortController();
    const timer = window.setTimeout(() => ctrl.abort(), 25_000);
    try {
      const r = await fetch(trialMode ? "/api/billing/trial" : "/api/billing/checkout", { method: "POST", headers: { "Content-Type": "application/json" }, cache: "no-store", signal: ctrl.signal,
        body: JSON.stringify({ plan: selected.id, cycle, name, cpfCnpj: doc, ...(trialMode ? { acceptsTrialTerms: renewal } : { acceptsRenewal: renewal }) }) });
      const data = await r.json().catch(() => null);
      if (r.status === 401 || (r.status === 403 && data?.code === "MFA_REQUIRED")) { setNeedsLogin(true); setBusy(false); return; }
      const url = trialMode ? data?.link : data?.invoiceUrl;
      if (!r.ok || typeof url !== "string") throw new Error(`${data?.error ?? "Não foi possível abrir o pagamento."} (${r.status})`);
      setPayLink(url);
      window.location.assign(url);
      window.setTimeout(() => setBusy(false), 4000);
    } catch (e) {
      const aborted = e instanceof DOMException && e.name === "AbortError";
      setError(aborted ? "O pagamento demorou para responder. Tente de novo em instantes." : e instanceof Error ? e.message : "Não foi possível abrir o pagamento.");
      setBusy(false);
      requestAnimationFrame(() => document.getElementById("checkout-error")?.scrollIntoView({ block: "center" }));
    } finally { window.clearTimeout(timer); }
  }


  return (
    <>
      {trialNote && <p role="status" className="mx-auto mt-6 max-w-xl rounded-2xl border border-violet-400/40 bg-violet-500/10 p-4 text-center text-sm text-violet-100"><T>{trialNote === "waiting" ? "Confirmando seu cartão com o Asaas… leva alguns segundos." : "O Asaas ainda não confirmou seu cartão. Se você concluiu o cadastro, volte aqui em alguns minutos: o teste começa sozinho."}</T></p>}
      {usd && !inAndroidApp && (
        <div className="mt-8 flex justify-center">
          <div role="radiogroup" aria-label={t("Moeda")} className="inline-flex rounded-xl bg-white/[0.05] p-1 text-xs font-semibold">
            <button type="button" role="radio" aria-checked={currency === "BRL"} onClick={() => setCurrency("BRL")} className={`h-9 rounded-lg px-4 ${currency === "BRL" ? "bg-white/15 text-white" : "text-slate-300"}`}><T>{"🇧🇷 Brasil · R$"}</T></button>
            <button type="button" role="radio" aria-checked={currency === "USD"} onClick={() => setCurrency("USD")} className={`h-9 rounded-lg px-4 ${currency === "USD" ? "bg-white/15 text-white" : "text-slate-300"}`}><T>{"🌎 Internacional · US$"}</T></button>
          </div>
        </div>
      )}
      <div className="mt-6 flex justify-center">
        <div role="radiogroup" aria-label={t("Período de cobrança")} className="inline-flex rounded-xl bg-white/[0.05] p-1 text-sm font-semibold">
          {(["MONTHLY", "YEARLY"] as const).map(c => (
            <button key={c} type="button" role="radio" aria-checked={cycle === c} onClick={() => setCycle(c)} className={`h-10 rounded-lg px-5 transition ${cycle === c ? "bg-violet-600 text-white" : "text-slate-300 hover:text-white"}`}>
              {c === "MONTHLY" ? t("Mensal") : <><T>{"Anual"}</T> <span className="ml-1 rounded-full bg-emerald-400/20 px-2 py-0.5 text-[11px] text-emerald-200"><T>{"2 meses grátis"}</T></span></>}
            </button>
          ))}
        </div>
      </div>

      <div id="planos" className="mt-8 grid gap-5 md:grid-cols-3">
        {plans.map(plan => {
          const featured = plan.id === "pro";
          const yearly = cycle === "YEARLY" && plan.id !== "free";
          const price = international && plan.id !== "free" ? usd![plan.id][yearly ? "YEARLY" : "MONTHLY"] : yearly ? plan.yearlyPriceCents : plan.monthlyPriceCents;
          const cur = international ? "USD" : "BRL";
          return (
            <section key={plan.id} id={plan.id} className={`scroll-mt-24 relative flex flex-col rounded-3xl border p-7 ${featured ? "border-violet-400 bg-gradient-to-b from-violet-900/50 to-[#120a2e] shadow-2xl shadow-violet-900/40 md:-mt-3 md:pb-10" : "border-white/10 bg-white/[0.03]"}`}>
              {featured && <span className="absolute -top-3 left-1/2 -translate-x-1/2 rounded-full bg-violet-500 px-3 py-1 text-xs font-semibold"><T>{"Recomendado"}</T></span>}
              <h2 className="text-xl font-semibold">{plan.name}</h2>
              <p className="mt-1 min-h-10 text-sm text-zinc-400">{t(details[plan.id].tagline)}</p>
              <p className="mt-6"><span className="text-4xl font-bold">{money(price, cur)}</span><span className="text-sm text-zinc-400"> <T>{yearly ? "/ano" : "/mês"}</T></span></p>
              <p className="mt-1 min-h-4 text-xs text-emerald-200">{yearly ? t("equivale a {price}/mês", { price: money(Math.round(price / 12), cur) }) : ""}</p>
              <p className="mt-1 text-xs text-violet-200">{t("{n} conversas com a MIKA por dia", { n: plan.aiMessagesPerDay })}</p>
              <ul className="mt-6 flex-1 space-y-3 text-sm">
                {details[plan.id].highlights.map(item => <li key={item} className="flex gap-2"><span aria-hidden="true" className="text-emerald-300">✓</span><span className="text-zinc-200">{t(item)}</span></li>)}
              </ul>
              {currentPlan === plan.id ? (
                <a href="#minha-assinatura" className="mt-8 block rounded-xl border border-emerald-400/60 bg-emerald-500/10 px-4 py-3 text-center text-sm font-semibold text-emerald-100"><T>{"✓ Seu plano atual"}</T></a>
              ) : currentPlan && plan.id === "free" ? (
                <div className="mt-8 rounded-xl border border-white/10 px-4 py-3 text-center text-sm text-zinc-400"><T>{"Incluído no seu plano"}</T></div>
              ) : currentPlan === "premium" && plan.id === "pro" ? (
                <div className="mt-8 rounded-xl border border-white/10 px-4 py-3 text-center text-sm text-zinc-400"><T>{"Você já tem o Premium"}</T></div>
              ) : plan.id === "free" ? <FreePlanAction /> : international ? (
                <button type="button" disabled={busy} onClick={() => void payInternational(plan)} className={`mt-8 h-12 w-full rounded-xl text-sm font-semibold disabled:opacity-60 ${featured ? "bg-gradient-to-r from-violet-600 to-fuchsia-600" : "border border-violet-400/50 text-violet-100 hover:bg-violet-500/10"}`}>{t("Assinar {plan}", { plan: plan.name })}</button>
              ) : checkoutOpen ? (
                <div className="mt-8 space-y-2">
                  {trial?.eligible && <button type="button" onClick={() => { setSelected(plan); setTrialMode(true); setRenewal(false); setError(null); setPayLink(null); }} className={`h-12 w-full rounded-xl text-sm font-semibold ${featured ? "bg-gradient-to-r from-violet-600 to-fuchsia-600" : "border border-violet-400/50 text-violet-100 hover:bg-violet-500/10"}`}><T>{"Testar 7 dias grátis"}</T></button>}
                  <button type="button" data-plan={plan.id} onClick={() => { setSelected(plan); setTrialMode(false); setRenewal(false); setError(null); setPayLink(null); }} className={trial?.eligible ? "h-10 w-full rounded-xl text-sm text-violet-200 underline-offset-2 hover:underline" : `h-12 w-full rounded-xl text-sm font-semibold ${featured ? "bg-gradient-to-r from-violet-600 to-fuchsia-600" : "border border-violet-400/50 text-violet-100 hover:bg-violet-500/10"}`}>{trial?.eligible ? t("Assinar {plan} agora", { plan: plan.name }) : t("Assinar {plan}", { plan: plan.name })}</button>
                </div>
              ) : (
                <button type="button" disabled aria-label={t(inAndroidApp ? "Assinatura {plan} ainda não disponível no app" : "Assinatura {plan} em breve", { plan: plan.name })} className={`mt-8 h-12 w-full cursor-not-allowed rounded-xl text-sm font-semibold ${featured ? "bg-violet-500/40 text-white/80" : "border border-white/15 text-zinc-300"}`}><T>{inAndroidApp ? "Assinatura ainda não disponível no app" : "Em breve"}</T></button>
              )}
            </section>
          );
        })}
      </div>

      {international && (
        <p className="mx-auto mt-4 max-w-xl text-center text-xs text-zinc-400"><T>{"🔒 Pagamento internacional pela Paddle (cartão, PayPal, Apple Pay ou Google Pay). Impostos do seu país podem ser somados no checkout. A Paddle é a revendedora oficial e emite o recibo."}</T></p>
      )}
      {error && !selected && <p role="alert" className="mt-3 text-center text-sm text-rose-300">{t(error)}</p>}
      {selected && (
        <div role="dialog" aria-modal="true" aria-label={`Assinar ${selected.name}`} className="fixed inset-0 z-[60] flex items-end justify-center bg-black/70 p-4 backdrop-blur sm:items-center">
          <div className="max-h-[92dvh] w-full max-w-md overflow-y-auto rounded-3xl border border-violet-400/40 bg-[#120d26] p-6 text-white">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-xs uppercase tracking-wider text-violet-300"><T>{trialMode ? "Teste grátis de 7 dias" : "Assinatura"}</T></p>
                <h3 className="text-xl font-semibold">{selected.name} {cycle === "YEARLY" ? "anual" : "mensal"}</h3>
                <p className="text-sm text-zinc-300">{money(cycle === "YEARLY" ? selected.yearlyPriceCents : selected.monthlyPriceCents)} {cycle === "YEARLY" ? t("por ano") : t("por mês")}</p>
              </div>
              <button type="button" onClick={() => setSelected(null)} aria-label="Fechar" className="rounded-lg px-2 py-1 text-zinc-300 hover:bg-white/10">✕</button>
            </div>
            {needsLogin ? (
              <div className="mt-5 rounded-2xl border border-violet-400/40 bg-violet-500/10 p-4">
                <p className="text-sm font-semibold"><T>{"Entre na sua conta para assinar"}</T></p>
                <p className="mt-1 text-sm text-zinc-300"><T>{"O plano fica ligado à sua conta. Depois de entrar, você volta para esta página."}</T></p>
                <a href="/login?next=%2Fplanos" className="mt-4 flex h-12 w-full items-center justify-center rounded-xl bg-gradient-to-r from-violet-600 to-fuchsia-600 font-semibold"><T>{"Entrar e continuar"}</T></a>
                <a href="/login?next=%2Fplanos&mode=signup" className="mt-2 block text-center text-sm text-violet-200 underline"><T>{"Ainda não tenho conta"}</T></a>
              </div>
            ) : (<>
            <label className="mt-5 block text-sm"><T>{"Nome completo"}</T><input className={field + " mt-1"} value={name} maxLength={120} autoComplete="name" onChange={e => setName(e.target.value)} /></label>
            <label className="mt-3 block text-sm"><T>{"CPF ou CNPJ"}</T><input className={field + " mt-1"} value={doc} inputMode="numeric" maxLength={18} placeholder={t("Somente números")} onChange={e => setDoc(e.target.value)} /></label>
            <p className="mt-1 text-xs text-zinc-400"><T>{"Exigido para emitir a cobrança. Usado só para pagamento e nota fiscal."}</T></p>
            <label className="mt-4 flex items-start gap-2 text-sm text-zinc-200"><input type="checkbox" checked={renewal} onChange={e => setRenewal(e.target.checked)} className="mt-1" />
              {trialMode
                ? <span>{t(cycle === "YEARLY"
                    ? "Entendo que uso o {plan} grátis por 7 dias e que, se eu não cancelar antes, a primeira cobrança de {value} será feita no cartão em {date}, renovando a cada ano até eu cancelar."
                    : "Entendo que uso o {plan} grátis por 7 dias e que, se eu não cancelar antes, a primeira cobrança de {value} será feita no cartão em {date}, renovando a cada mês até eu cancelar.",
                    { plan: selected.name, value: money(cycle === "YEARLY" ? selected.yearlyPriceCents : selected.monthlyPriceCents), date: trial?.chargeOn ? trial.chargeOn.split("-").reverse().join("/") : t("8 dias") })}</span>
                : <span>{cycle === "YEARLY" ? t("Entendo que a assinatura renova automaticamente a cada ano até eu cancelar, e que posso desistir em até 7 dias com reembolso integral.") : t("Entendo que a assinatura renova automaticamente a cada mês até eu cancelar, e que posso desistir em até 7 dias com reembolso integral.")}</span>}</label>
            {trialMode
              ? <p className="mt-4 rounded-xl bg-white/[0.05] p-3 text-xs text-zinc-300"><T>{"🔒 Você cadastra o cartão de crédito na página segura do Asaas, e nada é cobrado hoje. Dois dias antes da primeira cobrança avisamos no seu e-mail. Para cancelar sem custo, vá em Planos → Minha assinatura antes da data."}</T></p>
              : <p className="mt-4 rounded-xl bg-white/[0.05] p-3 text-xs text-zinc-300"><T>{"🔒 O pagamento é feito na página segura do Asaas, com"}</T> <strong><T>{"Pix, cartão ou boleto"}</T></strong><T>{". A MYRYRA não recebe os dados do seu cartão. O plano é ativado assim que o pagamento é confirmado."}</T></p>}
            {error && <p id="checkout-error" role="alert" className="mt-3 rounded-xl border border-rose-400/50 bg-rose-500/15 p-3 text-sm font-semibold text-rose-100">⚠️ {t(error.replace(/ \(\d{3}\)$/, ""))}{/ \(\d{3}\)$/.test(error) ? ` ${error.slice(-5)}` : ""}</p>}
            {payLink && !error && <a href={payLink} className="mt-3 block rounded-xl border border-violet-300/40 p-3 text-center text-sm font-semibold text-violet-100 underline"><T>{"Não abriu? Toque aqui para ir ao pagamento"}</T></a>}
            <button type="button" disabled={busy || name.trim().length < 3 || doc.replace(/\D/g, "").length < 11 || !renewal} onClick={() => void pay()} className="mt-5 h-12 w-full rounded-xl bg-gradient-to-r from-violet-600 to-fuchsia-600 font-semibold disabled:opacity-50"><T>{busy ? "Abrindo pagamento..." : trialMode ? "Cadastrar cartão e começar o teste" : "Ir para o pagamento"}</T></button>
            </>)}
          </div>
        </div>
      )}
    </>
  );
}
