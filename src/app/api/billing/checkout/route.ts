import { isAndroidAppRequest } from "@/lib/android-app";
import { NextResponse } from "next/server";
import { checkoutEnabled } from "@/lib/billing/asaas";
import { startCheckout } from "@/lib/billing/checkout";
import { normalizeCpfCnpj } from "@/lib/billing/document";
import { hasCurrentLegalAcceptance } from "@/lib/privacy/legal-acceptance";
import { noStore, readSmallJson, requireUser } from "@/lib/supabase/route-auth";

// Starts a Pro/Premium subscription and returns the Asaas-hosted payment page.
// Closed unless BILLING_CHECKOUT_ENABLED=true (and, in production, explicit live authorization).
export async function POST(request: Request) {
  if (isAndroidAppRequest(request)) return NextResponse.json({ error: "A contratação de planos ainda não está disponível no app Android." }, { status: 403, headers: { "Cache-Control": "no-store" } });
  if (!checkoutEnabled()) return NextResponse.json({ error: "Contratação ainda não disponível." }, { status: 503, headers: noStore });
  const body = await readSmallJson(request, 1024);
  if (body instanceof NextResponse) return body;
  const plan = body.plan === "pro" || body.plan === "premium" ? body.plan : null;
  const cycle = body.cycle === "YEARLY" ? "YEARLY" : body.cycle === "MONTHLY" ? "MONTHLY" : null;
  const name = typeof body.name === "string" ? body.name.trim().replace(/\s+/g, " ") : "";
  const cpfCnpj = normalizeCpfCnpj(body.cpfCnpj);
  if (!plan || !cycle) return NextResponse.json({ error: "Escolha o plano e o período." }, { status: 400, headers: noStore });
  if (name.length < 3 || name.length > 120 || !/^[\p{L}][\p{L} .'-]+$/u.test(name)) return NextResponse.json({ error: "Informe seu nome completo." }, { status: 400, headers: noStore });
  if (!cpfCnpj) return NextResponse.json({ error: "CPF ou CNPJ inválido." }, { status: 400, headers: noStore });
  if (body.acceptsRenewal !== true) return NextResponse.json({ error: "Confirme que entendeu a renovação automática." }, { status: 400, headers: noStore });
  const auth = await requireUser();
  if ("response" in auth) return auth.response;
  if (process.env.MYRYRA_LEGAL_ACCEPTANCE_GATE_ENABLED === "true" && !(await hasCurrentLegalAcceptance(auth.user.id, auth.supabase)))
    return NextResponse.json({ error: "Aceite dos documentos legais vigentes necessário.", code: "LEGAL_ACCEPTANCE_REQUIRED" }, { status: 403, headers: noStore });
  if (!auth.user.email) return NextResponse.json({ error: "Sua conta precisa de um e-mail confirmado." }, { status: 400, headers: noStore });
  try {
    const result = await startCheckout({ userId: auth.user.id, email: auth.user.email, name, cpfCnpj, plan, cycle });
    return NextResponse.json(result, { headers: noStore });
  } catch (error) {
    const code = (error as { code?: string }).code;
    if (code === "ALREADY_ACTIVE") return NextResponse.json({ error: "Você já tem um plano ativo.", code }, { status: 409, headers: noStore });
    console.error("[billing-checkout] failed", { reason: error instanceof Error ? error.message.slice(0, 120) : "unknown" });
    return NextResponse.json({ error: "Não foi possível abrir o pagamento agora. Tente de novo em instantes." }, { status: 503, headers: noStore });
  }
}
