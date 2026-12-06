import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

const headers = { "Cache-Control": "private, no-store" };

/** New account links itself to the inviter's code (rules enforced in the database). */
export async function POST(request: Request) {
  const supabase = await createClient();
  const { data: { user }, error } = await supabase.auth.getUser();
  if (error || !user) return NextResponse.json({ error: "Autenticação necessária." }, { status: 401, headers });
  const body = await request.json().catch(() => null) as { code?: unknown } | null;
  const code = typeof body?.code === "string" ? body.code.trim().toUpperCase() : "";
  if (!/^[A-Z2-9]{8}$/.test(code)) return NextResponse.json({ result: "invalid" }, { headers });
  const { data, error: claimError } = await supabase.rpc("myryra_claim_referral", { p_code: code });
  if (claimError) return NextResponse.json({ error: "Não foi possível registrar o convite." }, { status: 503, headers });
  return NextResponse.json({ result: data }, { headers });
}
