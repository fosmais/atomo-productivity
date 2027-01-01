import { isAndroidAppRequest } from "@/lib/android-app";
import { NextResponse } from "next/server";
import { checkoutEnabled } from "@/lib/billing/asaas";
import { normalizeCpfCnpj } from "@/lib/billing/document";
import { linkTrialSubscription, startTrial, trialEnabled, trialStatus, TRIAL_DAYS, trialChargeDate } from "@/lib/billing/trial";
import { hasCurrentLegalAcceptance } from "@/lib/privacy/legal-acceptance";
import { noStore, readSmallJson, requireUser } from "@/lib/supabase/route-auth";

/** Can I start the 7-day trial, and what is the state of mine? */
export async function GET() {
  const auth = await requireUser();
  if ("response" in auth) return auth.response;
  if (!trialEnabled() || !checkoutEnabled()) return NextResponse.json({ eligible: false, reason: "disabled" }, { headers: noStore });
  try {
    // Card registered but the person closed the tab before coming back: link it now.
    await linkTrialSubscription(auth.user.id).catch(() => false);
    return NextResponse.json({ ...(await trialStatus(auth.user.id)), days: TRIAL_DAYS, chargeOnIfStartedToday: trialChargeDate() }, { headers: noStore });
  } catch {
    return NextResponse.json({ eligible: false, reason: "disabled" }, { headers: noStore });
  }
}

/** Starts the 7-day trial with a card on the Asaas page; the first charge is on the 8th day. */
export async function POST(request: Request) {
  if (isAndroidAppRequest(request)) return NextResponse.json({ error: "A contratação de planos ainda não está disponível no app Android." }, { status: 403, headers: noStore });
  if (!trialEnabled() || !checkoutEnabled()) return NextResponse.json({ error: "Teste grátis indisponível no momento." }, { status: 503, headers: noStore });
  const body = await readSmallJson(request, 1024);
  if (body instanceof NextResponse) return body;
  const plan = body.plan === "pro" || body.plan === "premium" ? body.plan : null;
  const cycle = body.cycle === "YEARLY" ? "YEARLY" : body.cycle === "MONTHLY" ? "MONTHLY" : null;
  const name = typeof body.name === "string" ? body.name.trim().replace(/\s+/g, " ") : "";
  const cpfCnpj = normalizeCpfCnpj(body.cpfCnpj);
  if (!plan || !cycle) return NextResponse.json({ error: "Escolha o plano e o período." }, { status: 400, headers: noStore });
  if (name.length < 3 || name.length > 120 || !/^[\p{L}][\p{L} .'-]+$/u.test(name)) return NextResponse.json({ error: "Informe seu nome completo." }, { status: 400, headers: noStore });
  if (!cpfCnpj) return NextResponse.json({ error: "CPF ou CNPJ inválido." }, { status: 400, headers: noStore });
  if (body.acceptsTrialTerms !== true) return NextResponse.json({ error: "Confirme que entendeu quando a cobrança começa." }, { status: 400, headers: noStore });
  const auth = await requireUser();
  if ("response" in auth) return auth.response;
  if (process.env.MYRYRA_LEGAL_ACCEPTANCE_GATE_ENABLED === "true" && !(await hasCurrentLegalAcceptance(auth.user.id, auth.supabase)))
    return NextResponse.json({ error: "Aceite dos documentos legais vigentes necessário.", code: "LEGAL_ACCEPTANCE_REQUIRED" }, { status: 403, headers: noStore });
  if (!auth.user.email) return NextResponse.json({ error: "Sua conta precisa de um e-mail confirmado." }, { status: 400, headers: noStore });
  try {
    return NextResponse.json(await startTrial({ userId: auth.user.id, email: auth.user.email, name, cpfCnpj, plan, cycle }), { headers: noStore });
  } catch (error) {
    const code = (error as { code?: string }).code;
    if (code === "TRIAL_STARTED") return NextResponse.json({ error: "Seu teste grátis já começou. Atualize a página para ver.", code }, { status: 409, headers: noStore });
    if (code === "TRIAL_USED") return NextResponse.json({ error: "O teste grátis já foi usado nesta conta ou com este CPF/CNPJ. Você ainda pode assinar normalmente.", code }, { status: 409, headers: noStore });
    if (code === "ALREADY_ACTIVE" || code === "ALREADY_PAID") return NextResponse.json({ error: "O teste grátis é para quem ainda não assinou. Você pode assinar normalmente.", code }, { status: 409, headers: noStore });
    console.error("[billing-trial] failed", { reason: error instanceof Error ? error.message.slice(0, 120) : "unknown" });
    return NextResponse.json({ error: "Não foi possível abrir o teste agora. Tente de novo em instantes." }, { status: 503, headers: noStore });
  }
}
