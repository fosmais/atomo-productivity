import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

const headers = { "Cache-Control": "private, no-store" };

/** Inviter's personal code + summary. Pending rewards are granted inside the RPC (idempotent). */
export async function GET() {
  const supabase = await createClient();
  const { data: { user }, error } = await supabase.auth.getUser();
  if (error || !user) return NextResponse.json({ error: "Autenticação necessária." }, { status: 401, headers });
  const [code, summary] = await Promise.all([supabase.rpc("myryra_get_referral_code"), supabase.rpc("myryra_referral_summary")]);
  if (code.error || summary.error) return NextResponse.json({ error: "Convites indisponíveis agora." }, { status: 503, headers });
  const row = Array.isArray(summary.data) ? summary.data[0] : summary.data;
  return NextResponse.json({ code: code.data, invited: row?.invited ?? 0, qualified: row?.qualified ?? 0, rewarded: row?.rewarded ?? 0 }, { headers });
}
