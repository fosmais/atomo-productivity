import { NextResponse } from "next/server";
import { checkoutEnabled } from "@/lib/billing/asaas";
import { cancelSubscription } from "@/lib/billing/checkout";
import { noStore, readSmallJson, requireUser } from "@/lib/supabase/route-auth";

// Cancels future charges. Access stays until the end of the paid period (Termos, item 7).
export async function POST(request: Request) {
  if (!checkoutEnabled()) return NextResponse.json({ error: "Gestão de assinatura indisponível." }, { status: 503, headers: noStore });
  const body = await readSmallJson(request, 256);
  if (body instanceof NextResponse) return body;
  if (body.confirm !== true) return NextResponse.json({ error: "Confirme o cancelamento." }, { status: 400, headers: noStore });
  const auth = await requireUser();
  if ("response" in auth) return auth.response;
  try {
    return NextResponse.json(await cancelSubscription(auth.user.id), { headers: noStore });
  } catch (error) {
    if ((error as { code?: string }).code === "NOT_FOUND") return NextResponse.json({ error: "Nenhuma assinatura ativa para cancelar." }, { status: 404, headers: noStore });
    console.error("[billing-cancel] failed", { reason: error instanceof Error ? error.message.slice(0, 120) : "unknown" });
    return NextResponse.json({ error: "Não foi possível cancelar agora. Tente de novo ou fale com a MIKA." }, { status: 503, headers: noStore });
  }
}
