import { isAndroidAppRequest } from "@/lib/android-app";
import { NextResponse } from "next/server";
import { checkoutEnabled } from "@/lib/billing/asaas";
import { startCheckout } from "@/lib/billing/checkout";
import { normalizeCpfCnpj } from "@/lib/billing/document";
import { hasCurrentLegalAcceptance } from "@/lib/privacy/legal-acceptance";
import { noStore, readSmallJson, requireUser } from "@/lib/supabase/route-auth";

// Every refusal leaves a reason in the logs (no personal data), so a "nothing happens" report can be traced.
function refuse(status: number, reason: string, error: string, extra: Record<string, unknown> = {}) {
  (status >= 500 || status === 401 || status === 403 ? console.error : console.warn)("[billing-checkout] refused", { status, reason });
  return NextResponse.json({ error, ...extra }, { status, headers: noStore });
}

// Starts a Pro/Premium subscription and returns the Asaas-hosted payment page.
// Closed unless BILLING_CHECKOUT_ENABLED=true (and, in production, explicit live authorization).
export async function POST(request: Request) {
  if (isAndroidAppRequest(request)) return refuse(403, "android_app", "A contratação de planos ainda não está disponível no app Android.");
  if (!checkoutEnabled()) return refuse(503, "checkout_disabled", "Contratação ainda não disponível.");
  const body = await readSmallJson(request, 1024);
  if (body instanceof NextResponse) return body;
  const plan = body.plan === "pro" || body.plan === "premium" ? body.plan : null;
  const cycle = body.cycle === "YEARLY" ? "YEARLY" : body.cycle === "MONTHLY" ? "MONTHLY" : null;
  const name = typeof body.name === "string" ? body.name.trim().replace(/\s+/g, " ") : "";
  const cpfCnpj = normalizeCpfCnpj(body.cpfCnpj);
  if (!plan || !cycle) return refuse(400, "plan_cycle", "Escolha o plano e o período.");
  if (name.length < 3 || name.length > 120 || !/^[\p{L}][\p{L} .'-]+$/u.test(name)) return refuse(400, "name", "Informe seu nome completo.");
  if (!cpfCnpj) return refuse(400, "document", "CPF ou CNPJ inválido.");
  if (body.acceptsRenewal !== true) return refuse(400, "renewal_terms", "Confirme que entendeu a renovação automática.");
  const auth = await requireUser();
  if ("response" in auth && auth.response) { console.error("[billing-checkout] refused", { status: auth.response.status, reason: "auth" }); return auth.response; }
  if (process.env.MYRYRA_LEGAL_ACCEPTANCE_GATE_ENABLED === "true" && !(await hasCurrentLegalAcceptance(auth.user.id, auth.supabase)))
    return refuse(403, "legal_acceptance", "Aceite dos documentos legais vigentes necessário.", { code: "LEGAL_ACCEPTANCE_REQUIRED" });
  if (!auth.user.email) return refuse(400, "email", "Sua conta precisa de um e-mail confirmado.");
  try {
    const result = await startCheckout({ userId: auth.user.id, email: auth.user.email, name, cpfCnpj, plan, cycle });
    return NextResponse.json(result, { headers: noStore });
  } catch (error) {
    const code = (error as { code?: string }).code;
    if (code === "ALREADY_ACTIVE") return refuse(409, "already_active", "Você já tem um plano ativo.", { code });
    console.error("[billing-checkout] failed", { reason: error instanceof Error ? error.message.slice(0, 120) : "unknown" });
    return NextResponse.json({ error: "Não foi possível abrir o pagamento agora. Tente de novo em instantes." }, { status: 503, headers: noStore });
  }
}
