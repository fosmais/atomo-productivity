import { NextResponse } from "next/server";
import { noStore, readSmallJson, requireUser } from "@/lib/supabase/route-auth";
import { createSupabaseAdmin } from "@/lib/supabase/admin";

const RECENT_LOGIN_MS = 30 * 60_000;

/**
 * Permanently deletes the signed-in account (LGPD + Google Play account deletion policy).
 * Requires: second factor when enrolled (requireUser), a sign-in in the last 30 minutes, and typing EXCLUIR.
 * Personal data is removed by ON DELETE CASCADE from auth.users. Active paid subscriptions must be cancelled first.
 */
export async function POST(request: Request) {
  const auth = await requireUser();
  if ("response" in auth) return auth.response;
  const body = await readSmallJson(request, 256);
  if (body instanceof NextResponse) return body;
  if (body.confirm !== "EXCLUIR") return NextResponse.json({ error: "Digite EXCLUIR para confirmar." }, { status: 400, headers: noStore });
  const { user, supabase } = auth;
  const lastSignIn = user.last_sign_in_at ? new Date(user.last_sign_in_at).getTime() : 0;
  if (Date.now() - lastSignIn > RECENT_LOGIN_MS)
    return NextResponse.json({ error: "Por segurança, entre novamente na sua conta e repita a exclusão.", code: "REAUTH_REQUIRED" }, { status: 403, headers: noStore });

  const admin = createSupabaseAdmin();
  const { data: paid } = await admin.from("billing_subscriptions").select("status,provider,current_period_end,cancel_at_period_end")
    .eq("user_id", user.id).eq("provider", "asaas").in("status", ["active", "trialing", "past_due"]).maybeSingle();
  // A trial already canceled has no charge ahead (Asaas removed it), so it does not hold the account.
  if (paid && !(paid.status === "trialing" && paid.cancel_at_period_end)) return NextResponse.json({ error: "Você tem uma assinatura paga ativa. Cancele em Planos antes de excluir a conta.", code: "ACTIVE_SUBSCRIPTION" }, { status: 409, headers: noStore });

  const { error } = await admin.auth.admin.deleteUser(user.id);
  if (error) {
    console.error("[account-delete] failed", { category: error.name });
    return NextResponse.json({ error: "Não conseguimos excluir agora. Escreva para support@myryra.com que fazemos por você." }, { status: 503, headers: noStore });
  }
  console.info("[account-delete] completed");
  await supabase.auth.signOut().catch(() => undefined);
  return NextResponse.json({ ok: true }, { headers: noStore });
}
