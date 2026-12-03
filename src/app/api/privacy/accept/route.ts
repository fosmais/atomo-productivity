import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

const headers = { "Cache-Control": "private, no-store" };
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/** Explicit acceptance of one currently published document version.
 * Never infer acceptance from sign-in, page views or a prechecked checkbox.
 */
export async function POST(request: Request) {
  const supabase = await createClient();
  const { data: auth, error: authError } = await supabase.auth.getUser();
  if (authError || !auth.user) return NextResponse.json({ error: "Autenticação necessária." }, { status: 401, headers });
  const assurance = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
  if (assurance.error) return NextResponse.json({ error: "Verificação de sessão indisponível." }, { status: 503, headers });
  if (assurance.data.nextLevel === "aal2" && assurance.data.currentLevel !== "aal2") {
    return NextResponse.json({ error: "Segundo fator obrigatório.", code: "MFA_REQUIRED" }, { status: 403, headers });
  }
  if ((request.headers.get("content-type") ?? "").split(";")[0].trim().toLowerCase() !== "application/json") {
    return NextResponse.json({ error: "Envie JSON." }, { status: 415, headers });
  }
  let input: unknown;
  try {
    const raw = await request.text();
    if (new TextEncoder().encode(raw).length > 2048) return NextResponse.json({ error: "Requisição muito grande." }, { status: 413, headers });
    input = JSON.parse(raw);
  } catch { return NextResponse.json({ error: "JSON inválido." }, { status: 400, headers }); }
  if (!input || typeof input !== "object" || Array.isArray(input)) return NextResponse.json({ error: "Dados inválidos." }, { status: 400, headers });
  const data = input as Record<string, unknown>;
  if (typeof data.documentVersionId !== "string" || !uuid.test(data.documentVersionId) ||
      typeof data.requestId !== "string" || !uuid.test(data.requestId) ||
      data.accepted !== true ||
      (data.evidenceSource !== "registration" && data.evidenceSource !== "google_onboarding" && data.evidenceSource !== "settings")) {
    return NextResponse.json({ error: "Aceite explícito, documento, origem e identificador são obrigatórios." }, { status: 422, headers });
  }
  const { data: acceptanceId, error } = await supabase.rpc("myryra_accept_legal_document", {
    p_document_version_id: data.documentVersionId,
    p_request_id: data.requestId,
    p_accepted: true,
  });
  if (error) {
    console.error("[LGPD QA]", { code: error.code, message: error.message });
    if (error.message === "MFA_REQUIRED") return NextResponse.json({ error: "Segundo fator obrigatório.", code: "MFA_REQUIRED" }, { status: 403, headers });
    if (error.message === "Invalid document version") return NextResponse.json({ error: "Uma nova versão foi publicada ou o documento não está vigente. Atualize a página." }, { status: 409, headers });
    if (error.message === "Request conflict") return NextResponse.json({ error: "Identificador de requisição já utilizado." }, { status: 409, headers });
    return NextResponse.json({ error: "Não foi possível registrar o aceite." }, { status: 503, headers });
  }
  if (!acceptanceId) return NextResponse.json({ error: "Registro indisponível." }, { status: 503, headers });
  return NextResponse.json({ accepted: true, documentVersionId: data.documentVersionId, acceptanceId }, { headers });
}
