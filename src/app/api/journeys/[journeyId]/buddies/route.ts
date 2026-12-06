import { NextResponse } from "next/server";
import { hasCurrentLegalAcceptance } from "@/lib/privacy/legal-acceptance";
import { noStore, readSmallJson, requireUser, uuidPattern } from "@/lib/supabase/route-auth";
import { checkBuddyLimit } from "@/lib/billing/plan-limits";

// Dupla de meta (E4) — owner side: list and create invites for one journey.
// Ending a pairing (owner or partner) is DELETE /api/buddies/[id].
type Context = { params: Promise<{ journeyId: string }> };

export async function GET(_request: Request, context: Context) {
  const { journeyId } = await context.params;
  if (!uuidPattern.test(journeyId)) return NextResponse.json({ error: "Identificador inválido." }, { status: 400, headers: noStore });
  const auth = await requireUser();
  if ("response" in auth) return auth.response;
  const { data, error } = await auth.supabase.from("myryra_journey_buddies")
    .select("id,invite_token,display_name,show_title,created_at,accepted_at")
    .eq("journey_id", journeyId).eq("owner_id", auth.user.id).is("ended_at", null)
    .order("created_at", { ascending: true }).limit(10);
  if (error) return NextResponse.json({ error: "Dupla indisponível." }, { status: 503, headers: noStore });
  // The token is only useful while the invite is pending.
  const buddies = (data ?? []).map(b => ({ ...b, invite_token: b.accepted_at ? null : b.invite_token }));
  return NextResponse.json({ buddies }, { headers: noStore });
}

export async function POST(request: Request, context: Context) {
  const { journeyId } = await context.params;
  if (!uuidPattern.test(journeyId)) return NextResponse.json({ error: "Identificador inválido." }, { status: 400, headers: noStore });
  const body = await readSmallJson(request);
  if (body instanceof NextResponse) return body;
  const displayName = typeof body.displayName === "string" ? body.displayName.trim() : "";
  if (!displayName || displayName.length > 40 || typeof body.showTitle !== "boolean")
    return NextResponse.json({ error: "Informe como você quer aparecer (até 40 letras)." }, { status: 400, headers: noStore });
  const auth = await requireUser();
  if ("response" in auth) return auth.response;
  if (process.env.MYRYRA_LEGAL_ACCEPTANCE_GATE_ENABLED === "true" && !(await hasCurrentLegalAcceptance(auth.user.id, auth.supabase)))
    return NextResponse.json({ error: "Aceite dos documentos legais vigentes necessário.", code: "LEGAL_ACCEPTANCE_REQUIRED" }, { status: 403, headers: noStore });
  try {
    const denial = await checkBuddyLimit(auth.supabase, auth.user.id, journeyId);
    if (denial) return NextResponse.json({ error: denial.error, code: denial.code, upgradeUrl: denial.upgradeUrl }, { status: 409, headers: noStore });
  } catch { return NextResponse.json({ error: "Não foi possível verificar seu plano. Tente de novo." }, { status: 503, headers: noStore }); }
  const { data, error } = await auth.supabase.rpc("myryra_create_buddy_invite", { p_journey_id: journeyId, p_display_name: displayName, p_show_title: body.showTitle });
  if (error?.code === "23514") return NextResponse.json({ error: "Limite de 3 pessoas por jornada.", code: "BUDDY_LIMIT" }, { status: 409, headers: noStore });
  if (error?.code === "22023") return NextResponse.json({ error: "Use apenas letras no nome exibido.", code: "INVALID_DISPLAY_NAME" }, { status: 400, headers: noStore });
  if (error?.code === "P0002") return NextResponse.json({ error: "Jornada não encontrada." }, { status: 404, headers: noStore });
  if (error || typeof data !== "string") return NextResponse.json({ error: "Não foi possível criar o convite." }, { status: 503, headers: noStore });
  return NextResponse.json({ inviteToken: data }, { status: 201, headers: noStore });
}
