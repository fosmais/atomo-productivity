import { NextResponse } from "next/server";
import { hasCurrentLegalAcceptance } from "@/lib/privacy/legal-acceptance";
import { noStore, requireUser } from "@/lib/supabase/route-auth";

// Dupla de meta (E4) — invite preview (GET) and acceptance (POST). Signed-in users only.
type Context = { params: Promise<{ token: string }> };
const tokenPattern = /^[0-9a-f]{32}$/;

export async function GET(_request: Request, context: Context) {
  const { token } = await context.params;
  if (!tokenPattern.test(token)) return NextResponse.json({ error: "Convite não encontrado." }, { status: 404, headers: noStore });
  const auth = await requireUser();
  if ("response" in auth) return auth.response;
  const { data, error } = await auth.supabase.rpc("myryra_preview_buddy_invite", { p_token: token });
  if (error) return NextResponse.json({ error: "Convite indisponível." }, { status: 503, headers: noStore });
  const invite = Array.isArray(data) ? data[0] : null;
  if (!invite) return NextResponse.json({ error: "Convite não encontrado." }, { status: 404, headers: noStore });
  return NextResponse.json({ invite }, { headers: noStore });
}

export async function POST(_request: Request, context: Context) {
  const { token } = await context.params;
  if (!tokenPattern.test(token)) return NextResponse.json({ error: "Convite não encontrado." }, { status: 404, headers: noStore });
  const auth = await requireUser();
  if ("response" in auth) return auth.response;
  if (process.env.MYRYRA_LEGAL_ACCEPTANCE_GATE_ENABLED === "true" && !(await hasCurrentLegalAcceptance(auth.user.id, auth.supabase)))
    return NextResponse.json({ error: "Aceite dos documentos legais vigentes necessário.", code: "LEGAL_ACCEPTANCE_REQUIRED" }, { status: 403, headers: noStore });
  const { error } = await auth.supabase.rpc("myryra_accept_buddy_invite", { p_token: token });
  if (error?.code === "23505") return NextResponse.json({ error: "Este convite já foi usado por outra pessoa.", code: "INVITE_USED" }, { status: 409, headers: noStore });
  if (error?.code === "22023") return NextResponse.json({ error: "Você não pode acompanhar a sua própria jornada.", code: "OWN_INVITE" }, { status: 400, headers: noStore });
  if (error?.code === "P0002") return NextResponse.json({ error: "Convite não encontrado ou encerrado." }, { status: 404, headers: noStore });
  if (error) return NextResponse.json({ error: "Não foi possível aceitar o convite." }, { status: 503, headers: noStore });
  return NextResponse.json({ accepted: true }, { headers: noStore });
}
