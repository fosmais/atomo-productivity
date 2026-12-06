import { NextResponse } from "next/server";
import { hasCurrentLegalAcceptance } from "@/lib/privacy/legal-acceptance";
import { noStore, readSmallJson, requireUser } from "@/lib/supabase/route-auth";

// Portfólio de conquistas — the owner reads and saves their opt-in public profile.
export async function GET() {
  const auth = await requireUser();
  if ("response" in auth) return auth.response;
  const [profile, certs] = await Promise.all([
    auth.supabase.from("myryra_public_profiles").select("handle,display_name,headline,enabled").eq("owner_id", auth.user.id).maybeSingle(),
    auth.supabase.from("myryra_progress_certificates").select("id", { count: "exact", head: true }).eq("owner_id", auth.user.id).is("revoked_at", null),
  ]);
  if (profile.error || certs.error) return NextResponse.json({ error: "Portfólio indisponível." }, { status: 503, headers: noStore });
  return NextResponse.json({ profile: profile.data ?? null, activeCertificates: certs.count ?? 0 }, { headers: noStore });
}

export async function POST(request: Request) {
  const body = await readSmallJson(request, 1024);
  if (body instanceof NextResponse) return body;
  const handle = typeof body.handle === "string" ? body.handle.trim().toLowerCase() : "";
  const displayName = typeof body.displayName === "string" ? body.displayName.trim() : "";
  const headline = typeof body.headline === "string" ? body.headline.trim() : "";
  if (!/^[a-z0-9](?:[a-z0-9-]{1,28}[a-z0-9])$/.test(handle))
    return NextResponse.json({ error: "Endereço: 3 a 30 caracteres, só letras minúsculas, números e hífen.", code: "INVALID_HANDLE" }, { status: 400, headers: noStore });
  if (!displayName || displayName.length > 40 || headline.length > 80 || typeof body.enabled !== "boolean")
    return NextResponse.json({ error: "Confira o nome (até 40) e a frase (até 80 caracteres)." }, { status: 400, headers: noStore });
  const auth = await requireUser();
  if ("response" in auth) return auth.response;
  if (process.env.MYRYRA_LEGAL_ACCEPTANCE_GATE_ENABLED === "true" && !(await hasCurrentLegalAcceptance(auth.user.id, auth.supabase)))
    return NextResponse.json({ error: "Aceite dos documentos legais vigentes necessário.", code: "LEGAL_ACCEPTANCE_REQUIRED" }, { status: 403, headers: noStore });
  const { data, error } = await auth.supabase.rpc("myryra_save_public_profile", { p_handle: handle, p_display_name: displayName, p_headline: headline || null, p_enabled: body.enabled });
  if (error?.code === "23505") return NextResponse.json({ error: "Esse endereço já está em uso. Tente outro.", code: "HANDLE_TAKEN" }, { status: 409, headers: noStore });
  if (error?.code === "22023") return NextResponse.json({ error: "Endereço reservado ou nome inválido (use só letras no nome).", code: "INVALID_PROFILE" }, { status: 400, headers: noStore });
  if (error || typeof data !== "string") return NextResponse.json({ error: "Não foi possível salvar agora." }, { status: 503, headers: noStore });
  return NextResponse.json({ handle: data, enabled: body.enabled }, { headers: noStore });
}
