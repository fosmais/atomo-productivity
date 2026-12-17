import { NextResponse } from "next/server";
import { checkoutEnabled } from "@/lib/billing/asaas";
import { cancelSubscription } from "@/lib/billing/checkout";
import { noStore, readSmallJson, requireUser } from "@/lib/supabase/route-auth";
import { createSupabaseAdmin } from "@/lib/supabase/admin";
import { cancelPaddleSubscription, paddleReady } from "@/lib/billing/paddle";

// Cancels future charges. Access stays until the end of the paid period (Termos, item 7).
export async function POST(request: Request) {
  const body = await readSmallJson(request, 256);
  if (body instanceof NextResponse) return body;
  if (body.confirm !== true) return NextResponse.json({ error: "Confirme o cancelamento." }, { status: 400, headers: noStore });
  const auth = await requireUser();
  if ("response" in auth) return auth.response;
  // International (Paddle) subscriptions are cancelled at Paddle; Brazilian ones at Asaas.
  const { data: sub } = await createSupabaseAdmin().from("billing_subscriptions").select("provider,provider_subscription_id,current_period_end,status").eq("user_id", auth.user.id).maybeSingle();
  if (sub?.provider === "paddle") {
    if (!paddleReady()) return NextResponse.json({ error: "Gestão de assinatura indisponível." }, { status: 503, headers: noStore });
    if (sub.status === "canceled") return NextResponse.json({ error: "Nenhuma assinatura ativa para cancelar." }, { status: 404, headers: noStore });
    try {
      await cancelPaddleSubscription(String(sub.provider_subscription_id));
      const { data: after } = await createSupabaseAdmin().from("billing_subscriptions").select("current_period_end").eq("user_id", auth.user.id).maybeSingle();
      return NextResponse.json({ accessUntil: after?.current_period_end ?? sub.current_period_end ?? null }, { headers: noStore });
    } catch (error) {
      console.error("[billing-cancel] paddle_failed", { reason: error instanceof Error ? error.message.slice(0, 120) : "unknown" });
      return NextResponse.json({ error: "Não foi possível cancelar agora. Tente de novo ou fale com a MIKA." }, { status: 503, headers: noStore });
    }
  }
  if (!checkoutEnabled()) return NextResponse.json({ error: "Gestão de assinatura indisponível." }, { status: 503, headers: noStore });
  try {
    return NextResponse.json(await cancelSubscription(auth.user.id), { headers: noStore });
  } catch (error) {
    if ((error as { code?: string }).code === "NOT_FOUND") return NextResponse.json({ error: "Nenhuma assinatura ativa para cancelar." }, { status: 404, headers: noStore });
    console.error("[billing-cancel] failed", { reason: error instanceof Error ? error.message.slice(0, 120) : "unknown" });
    return NextResponse.json({ error: "Não foi possível cancelar agora. Tente de novo ou fale com a MIKA." }, { status: 503, headers: noStore });
  }
}
