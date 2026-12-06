import { NextResponse } from "next/server";
import { checkoutEnabled } from "@/lib/billing/asaas";
import { syncUserPayments } from "@/lib/billing/checkout";
import { noStore, requireUser } from "@/lib/supabase/route-auth";

// Re-checks the caller's own payments with Asaas and activates verified ones (idempotent).
// Complements the webhook: access is granted even if a webhook is delayed or fails.
export async function POST() {
  if (!checkoutEnabled()) return NextResponse.json({ activated: 0 }, { headers: noStore });
  const auth = await requireUser();
  if ("response" in auth) return auth.response;
  try {
    return NextResponse.json({ activated: await syncUserPayments(auth.user.id) }, { headers: noStore });
  } catch {
    return NextResponse.json({ error: "Não foi possível verificar o pagamento agora." }, { status: 503, headers: noStore });
  }
}
