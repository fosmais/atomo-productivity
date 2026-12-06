import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createSupabaseAdmin } from "@/lib/supabase/admin";

const headers = { "Cache-Control": "private, no-store" };

/** Aggregated funnel for support admins (MFA required). Counts only, no personal data. */
export async function GET() {
  try {
    const client = await createClient();
    const { data: { user }, error } = await client.auth.getUser();
    if (error || !user) return NextResponse.json({ error: "Autenticação necessária." }, { status: 401, headers });
    const assurance = await client.auth.mfa.getAuthenticatorAssuranceLevel();
    if (assurance.error || assurance.data.currentLevel !== "aal2") return NextResponse.json({ error: "Verificação de segurança necessária." }, { status: 403, headers });
    const admin = createSupabaseAdmin();
    const { data: member, error: memberError } = await admin.from("support_admins").select("user_id").eq("user_id", user.id).maybeSingle();
    if (memberError || !member) return NextResponse.json({ error: "Acesso não autorizado." }, { status: 403, headers });
    const { data, error: funnelError } = await admin.rpc("myryra_admin_funnel", { p_weeks: 8 });
    if (funnelError) return NextResponse.json({ error: "Funil indisponível." }, { status: 503, headers });
    return NextResponse.json({ cohorts: data ?? [] }, { headers });
  } catch {
    return NextResponse.json({ error: "Funil indisponível." }, { status: 503, headers });
  }
}
