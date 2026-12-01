import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { hasCurrentLegalAcceptance } from "@/lib/privacy/legal-acceptance";

export const dynamic = "force-dynamic";
const headers = { "Cache-Control": "private, no-store" };

export async function GET() {
  const supabase = await createClient();
  const { data: auth, error } = await supabase.auth.getUser();
  if (error || !auth.user) return NextResponse.json({ error: "Autenticação necessária." }, { status: 401, headers });
  const enabled = process.env.MYRYRA_LEGAL_ACCEPTANCE_GATE_ENABLED === "true";
  if (!enabled) return NextResponse.json({ required: false, allowed: true }, { headers });
  const cutoff = Date.parse(process.env.MYRYRA_LEGAL_ACCEPTANCE_NEW_USERS_FROM ?? "");
  const created = Date.parse(auth.user.created_at);
  if (!Number.isFinite(cutoff) || !Number.isFinite(created)) {
    return NextResponse.json({ error: "Configuração de aceite indisponível." }, { status: 503, headers });
  }
  if (created < cutoff) return NextResponse.json({ required: false, allowed: true }, { headers });
  const allowed = await hasCurrentLegalAcceptance(auth.user.id);
  return NextResponse.json({ required: true, allowed }, { headers });
}
