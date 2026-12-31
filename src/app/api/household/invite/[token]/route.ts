import { NextResponse } from "next/server";
import { hasCurrentLegalAcceptance } from "@/lib/privacy/legal-acceptance";
import { noStore, readSmallJson, requireUser } from "@/lib/supabase/route-auth";
import { dbError, personName } from "@/lib/household/rules";

type Context = { params: Promise<{ token: string }> };
const tokenPattern = /^[0-9a-f]{32}$/;

/** Invite preview: house name and who invited (signed-in people only, no ids). */
export async function GET(_request: Request, context: Context) {
  const { token } = await context.params;
  if (!tokenPattern.test(token)) return NextResponse.json({ error: "Convite não encontrado." }, { status: 404, headers: noStore });
  const auth = await requireUser();
  if ("response" in auth) return auth.response;
  const { data, error } = await auth.supabase.rpc("myryra_household_invite_preview", { p_token: token });
  if (error) return NextResponse.json({ error: "Convite indisponível." }, { status: 503, headers: noStore });
  const invite = Array.isArray(data) ? data[0] : null;
  if (!invite) return NextResponse.json({ error: "Convite não encontrado." }, { status: 404, headers: noStore });
  return NextResponse.json({ invite: { houseName: invite.house_name, invitedBy: invite.invited_by, status: invite.status } }, { headers: noStore });
}

/** Join the house with the name the others will see. */
export async function POST(request: Request, context: Context) {
  const { token } = await context.params;
  if (!tokenPattern.test(token)) return NextResponse.json({ error: "Convite não encontrado." }, { status: 404, headers: noStore });
  const body = await readSmallJson(request, 256);
  if (body instanceof NextResponse) return body;
  const me = personName(body.displayName);
  if (!me) return NextResponse.json({ error: "Diga como a casa vai chamar você." }, { status: 400, headers: noStore });
  const auth = await requireUser();
  if ("response" in auth) return auth.response;
  if (process.env.MYRYRA_LEGAL_ACCEPTANCE_GATE_ENABLED === "true" && !(await hasCurrentLegalAcceptance(auth.user.id, auth.supabase)))
    return NextResponse.json({ error: "Aceite dos documentos legais vigentes necessário.", code: "LEGAL_ACCEPTANCE_REQUIRED" }, { status: 403, headers: noStore });
  const { data, error } = await auth.supabase.rpc("myryra_household_join", { p_token: token, p_display_name: me });
  if (error?.code === "P0002") return NextResponse.json({ error: "Este link não vale mais. Peça um novo para quem chamou você." }, { status: 404, headers: noStore });
  if (error) { const e = dbError(error.code); return NextResponse.json({ error: e.error }, { status: e.status, headers: noStore }); }
  return NextResponse.json({ houseId: data }, { headers: noStore });
}
