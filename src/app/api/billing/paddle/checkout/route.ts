import { NextResponse } from "next/server";
import { createSupabaseAdmin } from "@/lib/supabase/admin";
import { noStore, readSmallJson, requireUser } from "@/lib/supabase/route-auth";
import { paddleClientToken, paddleEnvironment, paddlePriceId, paddleReady } from "@/lib/billing/paddle";

/**
 * Prepares the Paddle overlay checkout (international, USD) for the signed-in person.
 * The user id goes as custom data; the plan is granted later only from Paddle's API (see the webhook).
 */
export async function POST(request: Request) {
  if (!paddleReady()) return NextResponse.json({ error: "Pagamento internacional indisponível no momento." }, { status: 503, headers: noStore });
  const body = await readSmallJson(request, 256);
  if (body instanceof NextResponse) return body;
  const plan = body.plan === "pro" || body.plan === "premium" ? body.plan : null;
  const cycle = body.cycle === "MONTHLY" || body.cycle === "YEARLY" ? body.cycle : null;
  if (!plan || !cycle) return NextResponse.json({ error: "Plano inválido." }, { status: 400, headers: noStore });
  const auth = await requireUser();
  if ("response" in auth) return auth.response;
  const { data: current } = await createSupabaseAdmin().from("billing_subscriptions").select("plan_id,status,current_period_end").eq("user_id", auth.user.id).maybeSingle();
  const active = current && (current.status === "active" || current.status === "trialing") && current.current_period_end && Date.parse(current.current_period_end) > Date.now()
    && (current.plan_id === "pro" || current.plan_id === "premium");
  if (active && (current.plan_id === "premium" || current.plan_id === plan))
    return NextResponse.json({ error: "Você já tem este plano ativo." }, { status: 409, headers: noStore });
  return NextResponse.json({
    environment: paddleEnvironment(),
    token: paddleClientToken(),
    priceId: paddlePriceId(plan, cycle),
    email: auth.user.email ?? null,
    customData: { user_id: auth.user.id },
  }, { headers: noStore });
}
