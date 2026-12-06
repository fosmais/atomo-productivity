import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { hasCurrentLegalAcceptance } from "@/lib/privacy/legal-acceptance";

// Certificado de Progresso verificável (estratégia E1).
// GET    -> the caller's active certificate for this journey (or null)
// POST   -> issue/refresh (opt-in fields only; counts are computed by the database)
// DELETE -> revoke (the public link stops working immediately)

type Context = { params: Promise<{ journeyId: string }> };
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const noStore = { "Cache-Control": "private, no-store" };

async function authorize(journeyId: string) {
  if (!uuid.test(journeyId)) return { response: NextResponse.json({ error: "Identificador inválido." }, { status: 400, headers: noStore }) };
  const supabase = await createClient();
  const { data: { user }, error } = await supabase.auth.getUser();
  if (error || !user) return { response: NextResponse.json({ error: "Autenticação necessária.", code: "COOKIE_SESSION_REQUIRED" }, { status: 401, headers: noStore }) };
  const assurance = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
  if (assurance.error) return { response: NextResponse.json({ error: "Verificação indisponível." }, { status: 503, headers: noStore }) };
  if (assurance.data.nextLevel === "aal2" && assurance.data.currentLevel !== "aal2")
    return { response: NextResponse.json({ error: "Verificação adicional necessária.", code: "MFA_REQUIRED" }, { status: 403, headers: noStore }) };
  return { supabase, user };
}

export async function GET(_request: Request, context: Context) {
  const { journeyId } = await context.params;
  const auth = await authorize(journeyId);
  if ("response" in auth) return auth.response;
  const { data, error } = await auth.supabase.from("myryra_progress_certificates")
    .select("public_token,display_name,journey_title,verified_missions,completed_missions,total_missions,issued_at")
    .eq("journey_id", journeyId).eq("owner_id", auth.user.id).is("revoked_at", null).maybeSingle();
  if (error) return NextResponse.json({ error: "Certificado indisponível." }, { status: 503, headers: noStore });
  return NextResponse.json({ certificate: data ?? null }, { headers: noStore });
}

export async function POST(request: Request, context: Context) {
  const { journeyId } = await context.params;
  if (!(request.headers.get("content-type") ?? "").toLowerCase().startsWith("application/json"))
    return NextResponse.json({ error: "Envie JSON." }, { status: 415, headers: noStore });
  let body: unknown;
  try {
    const raw = await request.text();
    if (raw.length > 512) return NextResponse.json({ error: "Solicitação muito grande." }, { status: 413, headers: noStore });
    body = JSON.parse(raw);
  } catch { return NextResponse.json({ error: "JSON inválido." }, { status: 400, headers: noStore }); }
  const record = body && typeof body === "object" && !Array.isArray(body) ? body as Record<string, unknown> : null;
  const displayName = record?.displayName ?? null;
  const showTitle = record?.showTitle;
  if (!record || typeof showTitle !== "boolean" || (displayName !== null && (typeof displayName !== "string" || displayName.trim().length > 40)))
    return NextResponse.json({ error: "Dados do certificado inválidos." }, { status: 400, headers: noStore });

  const auth = await authorize(journeyId);
  if ("response" in auth) return auth.response;
  if (process.env.MYRYRA_LEGAL_ACCEPTANCE_GATE_ENABLED === "true" && !(await hasCurrentLegalAcceptance(auth.user.id, auth.supabase)))
    return NextResponse.json({ error: "Aceite dos documentos legais vigentes necessário.", code: "LEGAL_ACCEPTANCE_REQUIRED" }, { status: 403, headers: noStore });

  const { data, error } = await auth.supabase.rpc("myryra_issue_progress_certificate", {
    p_journey_id: journeyId,
    p_display_name: typeof displayName === "string" && displayName.trim() ? displayName.trim() : null,
    p_show_title: showTitle,
  });
  if (error?.code === "23514") return NextResponse.json({ error: "Conclua ao menos uma missão com avaliação aprovada para gerar o certificado.", code: "NO_VERIFIED_PROGRESS" }, { status: 409, headers: noStore });
  if (error?.code === "22023") return NextResponse.json({ error: "Use apenas letras no nome exibido (até 40 caracteres).", code: "INVALID_DISPLAY_NAME" }, { status: 400, headers: noStore });
  if (error?.code === "P0002") return NextResponse.json({ error: "Jornada não encontrada." }, { status: 404, headers: noStore });
  const row = Array.isArray(data) ? data[0] : null;
  if (error || !row) return NextResponse.json({ error: "Não foi possível gerar o certificado." }, { status: 503, headers: noStore });
  return NextResponse.json({ certificate: row }, { status: 201, headers: noStore });
}

export async function DELETE(_request: Request, context: Context) {
  const { journeyId } = await context.params;
  const auth = await authorize(journeyId);
  if ("response" in auth) return auth.response;
  const { data, error } = await auth.supabase.rpc("myryra_revoke_progress_certificate", { p_journey_id: journeyId });
  if (error) return NextResponse.json({ error: "Não foi possível revogar o certificado." }, { status: 503, headers: noStore });
  return NextResponse.json({ revoked: data === true }, { headers: noStore });
}
