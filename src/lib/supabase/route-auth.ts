import "server-only";
import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

export const noStore = { "Cache-Control": "private, no-store" };
export const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/** Cookie session + AAL check shared by journey social routes. */
export async function requireUser() {
  const supabase = await createClient();
  const { data: { user }, error } = await supabase.auth.getUser();
  if (error || !user) return { response: NextResponse.json({ error: "Autenticação necessária.", code: "COOKIE_SESSION_REQUIRED" }, { status: 401, headers: noStore }) };
  const assurance = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
  if (assurance.error) return { response: NextResponse.json({ error: "Verificação indisponível." }, { status: 503, headers: noStore }) };
  if (assurance.data.nextLevel === "aal2" && assurance.data.currentLevel !== "aal2")
    return { response: NextResponse.json({ error: "Verificação adicional necessária.", code: "MFA_REQUIRED" }, { status: 403, headers: noStore }) };
  return { supabase, user };
}

export async function readSmallJson(request: Request, max = 512): Promise<Record<string, unknown> | NextResponse> {
  if (!(request.headers.get("content-type") ?? "").toLowerCase().startsWith("application/json"))
    return NextResponse.json({ error: "Envie JSON." }, { status: 415, headers: noStore });
  try {
    const raw = await request.text();
    if (raw.length > max) return NextResponse.json({ error: "Solicitação muito grande." }, { status: 413, headers: noStore });
    const parsed: unknown = JSON.parse(raw || "{}");
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new Error("invalid");
    return parsed as Record<string, unknown>;
  } catch { return NextResponse.json({ error: "JSON inválido." }, { status: 400, headers: noStore }); }
}
