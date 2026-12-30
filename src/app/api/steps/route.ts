import { NextResponse } from "next/server";
import { noStore, readSmallJson, requireUser } from "@/lib/supabase/route-auth";
import { hasCurrentLegalAcceptance } from "@/lib/privacy/legal-acceptance";
import { createSupabaseAdmin } from "@/lib/supabase/admin";

const MESSAGES: Record<string, [number, string]> = {
  INVALID_TITLE: [422, "Escreva o que você quer lembrar (de 2 a 120 letras)."],
  INVALID_TIME: [422, "Escolha um horário que ainda não passou."],
  DAILY_LIMIT: [429, "Você já marcou bastante coisa hoje. Use a agenda para o resto."],
};

/** Marks one thing with day, time and (if wanted) an e-mail reminder. */
export async function POST(request: Request) {
  const auth = await requireUser();
  if ("response" in auth) return auth.response;
  if (process.env.MYRYRA_LEGAL_ACCEPTANCE_GATE_ENABLED === "true" && !(await hasCurrentLegalAcceptance(auth.user.id)))
    return NextResponse.json({ error: "Aceite os documentos para continuar.", code: "LEGAL_REQUIRED" }, { status: 403, headers: noStore });
  const body = await readSmallJson(request, 1024);
  if (body instanceof NextResponse) return body;
  const at = typeof body.at === "string" ? Date.parse(body.at) : NaN;
  if (typeof body.title !== "string" || !Number.isFinite(at) || typeof body.email !== "boolean") return NextResponse.json({ error: "Dados inválidos." }, { status: 422, headers: noStore });
  const { data, error } = await createSupabaseAdmin().rpc("myryra_step_create", { p_owner: auth.user.id, p_title: body.title, p_at: new Date(at).toISOString(), p_email: body.email });
  if (error || typeof data !== "string") {
    const known = MESSAGES[error?.message ?? ""];
    if (!known) console.error("[steps] create_failed", { code: error?.code });
    return NextResponse.json({ error: known?.[1] ?? "Não foi possível salvar agora." }, { status: known?.[0] ?? 503, headers: noStore });
  }
  return NextResponse.json({ id: data }, { status: 201, headers: noStore });
}
