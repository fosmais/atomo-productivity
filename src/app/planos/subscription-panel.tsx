"use client";

import { T, useLocale, useT } from "@/components/i18n";
import { useEffect, useState } from "react";

type Subscription = {
  planId: string;
  status: string;
  provider: string | null;
  currentPeriodEnd: string | null;
  cancelAtPeriodEnd: boolean;
};
type ResponseData = { subscription: Subscription | null; checkoutEnabled: boolean };

const labels: Record<string, string> = {
  active: "Ativa", trialing: "Em teste", past_due: "Pagamento pendente",
  canceled: "Cancelada", unpaid: "Não paga", incomplete: "Aguardando confirmação",
};

export function FreePlanAction() {
  const [state, setState] = useState<"loading" | "authenticated" | "unknown" | "guest">("loading");
  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/billing/subscription", { cache: "no-store", signal: controller.signal })
      .then((response) => {
        if (controller.signal.aborted) return;
        setState(response.ok ? "authenticated" : response.status === 401 ? "guest" : "unknown");
      })
      .catch(() => { if (!controller.signal.aborted) setState("unknown"); });
    return () => controller.abort();
  }, []);
  if (state === "authenticated") return <div className="mt-8 rounded-xl border border-violet-500/50 bg-violet-500/10 px-4 py-3 text-center text-sm font-semibold text-violet-200"><T>{"Consulte seu plano em Minha assinatura abaixo"}</T></div>;
  if (state === "loading" || state === "unknown") return <div className="mt-8 rounded-xl border border-white/15 px-4 py-3 text-center text-sm text-zinc-300"><T>{state === "loading" ? "Verificando seu plano…" : "Consulte seu plano após entrar na conta"}</T></div>;
  return <a href="/login?mode=signup" className="mt-8 block rounded-xl bg-violet-600 px-4 py-3 text-center text-sm font-semibold text-white"><T>{"Criar minha conta grátis"}</T></a>;
}

export default function SubscriptionPanel() {
  const t = useT();
  const locale = useLocale();
  const [status, setStatus] = useState<"loading" | "ready" | "unauthorized" | "error">("loading");
  const [data, setData] = useState<ResponseData | null>(null);
  const [readAt, setReadAt] = useState(0);
  const [canceling, setCanceling] = useState(false);
  const [cancelNote, setCancelNote] = useState<string | null>(null);
  const [retain, setRetain] = useState(false);
  const [reason, setReason] = useState("");
  async function cancel() {
    setRetain(false); setCanceling(true); setCancelNote(null);
    // Reason only (no personal data), so we learn why people leave.
    if (reason) void fetch("/api/telemetry/client-error", { method: "POST", body: JSON.stringify({ kind: "feedback", page: "/planos", message: `cancel_reason:${reason}` }), keepalive: true }).catch(() => undefined);
    try {
      const r = await fetch("/api/billing/subscription/cancel", { method: "POST", headers: { "Content-Type": "application/json" }, cache: "no-store", body: JSON.stringify({ confirm: true }) });
      const out = await r.json().catch(() => null);
      if (!r.ok) throw new Error(out?.error ?? "Não foi possível cancelar.");
      if (!trialing) setCancelNote(out?.accessUntil ? `Renovação cancelada. Seu plano continua até ${new Date(out.accessUntil).toLocaleDateString("pt-BR")}.` : "Renovação cancelada.");
      setData(d => d?.subscription ? { ...d, subscription: { ...d.subscription, cancelAtPeriodEnd: true } } : d);
    } catch (e) { setCancelNote(e instanceof Error ? e.message : "Não foi possível cancelar."); }
    finally { setCanceling(false); }
  }

  useEffect(() => {
    const controller = new AbortController();
    // Coming back from the Asaas page: re-check payments first (idempotent), then read the subscription.
    fetch("/api/billing/subscription/sync", { method: "POST", cache: "no-store", signal: controller.signal }).catch(() => null)
      .then(() => fetch("/api/billing/subscription", { cache: "no-store", signal: controller.signal }))
      .then(async (response) => {
        if (response.status === 401 || response.status === 403) { setStatus("unauthorized"); return; }
        if (!response.ok) throw new Error("Subscription lookup failed");
        const payload = (await response.json()) as ResponseData;
        if (!controller.signal.aborted) { setReadAt(Date.now()); setData(payload); setStatus("ready"); }
      })
      .catch(() => { if (!controller.signal.aborted) setStatus("error"); });
    return () => controller.abort();
  }, []);

  // Trial access ends one day after the first charge date (time for the card to settle).
  const periodEnd = Date.parse(data?.subscription?.currentPeriodEnd ?? "");
  const trialing = data?.subscription?.status === "trialing" && periodEnd > readAt;
  const chargeDate = trialing ? new Date(periodEnd - 86_400_000).toLocaleDateString(locale === "en" ? "en-US" : "pt-BR", { timeZone: "America/Sao_Paulo" }) : "";

  return (
    <section id="minha-assinatura" aria-label={t("Minha assinatura")} className="mt-10 rounded-3xl border border-white/15 bg-slate-900/90 p-6">
      <h2 className="text-xl font-semibold"><T>{"Minha assinatura"}</T></h2>
      {status === "loading" && <p className="mt-3 text-sm text-zinc-300"><T>{"Consultando assinatura…"}</T></p>}
      {status === "unauthorized" && <p className="mt-3 text-sm text-zinc-300"><T>{"Entre na sua conta e conclua a verificação de segurança para consultar sua assinatura."}</T></p>}
      {status === "error" && <p role="status" className="mt-3 text-sm text-zinc-300"><T>{"Não foi possível consultar sua assinatura agora."}</T></p>}
      {status === "ready" && !data?.subscription && <p className="mt-3 text-sm text-zinc-300"><T>{"Plano atual: Free. Você está utilizando o plano gratuito da MYRYRA."}</T></p>}
      {status === "ready" && data?.subscription && (
        <div className="mt-4 space-y-2 text-sm text-zinc-200">
          <p><T>{"Plano registrado:"}</T> <strong className="text-white"><T>{data.subscription.planId === "premium" ? "Premium" : data.subscription.planId === "pro" ? "Pro" : "Free"}</T></strong></p>
          <p><T>{"Situação:"}</T> <strong className="text-white"><T>{labels[data.subscription.status] ?? "Em verificação"}</T></strong></p>
          {!trialing && data.subscription.currentPeriodEnd && !Number.isNaN(Date.parse(data.subscription.currentPeriodEnd)) && (
            <p>Fim do período registrado: {new Date(data.subscription.currentPeriodEnd).toLocaleDateString("pt-BR")}</p>
          )}
          {trialing && <p>{data.subscription.cancelAtPeriodEnd ? t("Teste cancelado: nada será cobrado. Você ainda usa o plano até {date}.", { date: chargeDate }) : t("Primeira cobrança em {date}. Cancele antes e nada é cobrado.", { date: chargeDate })}</p>}
          {!trialing && data.subscription.cancelAtPeriodEnd && <p><T>{"Cancelamento programado para o fim do período."}</T></p>}
          <p className="text-xs text-zinc-400"><T>{"O acesso efetivo depende da confirmação de pagamento e das regras de assinatura."}</T></p>
          {data.checkoutEnabled && (data.subscription.status === "active" || trialing) && !data.subscription.cancelAtPeriodEnd && (
            <button type="button" disabled={canceling} onClick={() => setRetain(true)} className="mt-2 rounded-lg border border-red-400/40 px-3 py-2 text-xs text-red-200 disabled:opacity-50"><T>{canceling ? "Cancelando..." : trialing ? "Cancelar o teste grátis" : "Cancelar renovação"}</T></button>
          )}
          {retain && (
            <div role="dialog" aria-labelledby="retain-title" className="mt-3 space-y-3 rounded-2xl border border-violet-400/30 bg-[#160f33] p-4 text-sm">
              <h3 id="retain-title" className="font-semibold text-white"><T>{"Antes de cancelar, você sabia?"}</T></h3>
              <ul className="space-y-1 text-xs text-slate-300">
                <li>• {t("Você continua com tudo até {date}.", { date: trialing ? chargeDate : data.subscription.currentPeriodEnd ? new Date(data.subscription.currentPeriodEnd).toLocaleDateString(locale === "en" ? "en-US" : "pt-BR") : t("o fim do período pago") })}</li>
                <li><T>{"• Depois, volta ao plano grátis: 10 conversas com a MIKA por dia e 1 jornada ativa. Suas jornadas e aulas ficam guardadas."}</T></li>
                {data.subscription.planId === "premium" && <li><T>{"• Se o preço pesa, o"}</T> <strong className="text-white"><T>{"Pro"}</T></strong> <T>{"custa R$ 29,90/mês e mantém 100 conversas por dia e 5 jornadas."}</T></li>}
              </ul>
              <label className="block text-xs text-slate-300"><T>{"O que mais pesou? (opcional)"}</T>
                <select value={reason} onChange={e => setReason(e.target.value)} className="mt-1 h-10 w-full rounded-lg border border-white/15 bg-slate-900 px-2 text-sm text-white">
                  <option value=""><T>{"Prefiro não dizer"}</T></option>
                  <option value="price"><T>{"Preço"}</T></option>
                  <option value="not_using"><T>{"Não estou usando"}</T></option>
                  <option value="missing_feature"><T>{"Falta algo que eu preciso"}</T></option>
                  <option value="problem"><T>{"Tive um problema"}</T></option>
                  <option value="other"><T>{"Outro motivo"}</T></option>
                </select>
              </label>
              {reason === "problem" && <p className="text-xs text-amber-200"><T>{"Sentimos muito. Toque em ✦ MIKA (canto da tela) e conte o que aconteceu: a gente resolve rápido."}</T></p>}
              <div className="flex flex-wrap gap-2">
                <button type="button" onClick={() => setRetain(false)} className="min-h-10 rounded-lg bg-violet-500 px-3 text-xs font-semibold text-white"><T>{"Manter meu plano"}</T></button>
                {data.subscription.planId === "premium" && <a href="#atendimento-financeiro" onClick={() => setRetain(false)} className="inline-flex min-h-10 items-center rounded-lg border border-white/20 px-3 text-xs font-semibold text-white"><T>{"Mudar para o Pro"}</T></a>}
                <button type="button" disabled={canceling} onClick={() => void cancel()} className="min-h-10 rounded-lg border border-red-400/40 px-3 text-xs text-red-200 disabled:opacity-50"><T>{"Cancelar a renovação mesmo assim"}</T></button>
              </div>
            </div>
          )}
          {cancelNote && <p role="status" className="text-xs text-violet-100">{t(cancelNote)}</p>}
          <p className="text-xs text-zinc-400"><T>{"Desistência em até 7 dias com reembolso integral: peça à MIKA em “Ajuda MIKA” ou escreva para support@myryra.com."}</T></p>
        </div>
      )}
      {status === "ready" && !data?.subscription && <a href="#planos" className="mt-3 inline-block text-sm text-violet-300 underline underline-offset-4"><T>{"Conhecer os planos Pro e Premium"}</T></a>}
      {data && !data.checkoutEnabled && <p className="mt-4 text-xs text-violet-200"><T>{"Os planos Pro e Premium ainda não estão disponíveis para contratação. Nenhuma cobrança será realizada nesta página."}</T></p>}
    </section>
  );
}
