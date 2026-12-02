import { authenticateMobile } from "@/lib/supabase/mobile-auth";
import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

export async function GET(request: Request) {
  const mobile = request.headers.has("authorization")
    ? await authenticateMobile(request, false)
    : null;

  if (mobile && !mobile.ok) return mobile.response;

  const supabase = mobile
    ? mobile.supabase
    : await createClient();
  const { data: { user }, error } = await supabase.auth.getUser(mobile?.token);
  if (error || !user) return NextResponse.json({ error: "Autenticação necessária." }, { status: 401 });
  const assurance = await supabase.auth.mfa.getAuthenticatorAssuranceLevel(mobile?.token);
  if (assurance.error || (assurance.data.nextLevel === "aal2" && assurance.data.currentLevel !== "aal2")) {
    return NextResponse.json({ error: "Verificação adicional necessária." }, { status: 403 });
  }
  let balance = 0;
  const recent: { amount: number; created_at: string; source_mission_id: string; mission_id: string | null; journey_id: string | null }[] = [];
  for (let offset = 0; ; offset += 1000) {
    const { data, error: dbError } = await supabase.from("myryra_journey_myra_ledger")
      .select("amount,created_at,source_mission_id,mission_id,journey_id")
      .eq("owner_id", user.id).order("created_at", { ascending: false })
      .order("id", { ascending: false }).range(offset, offset + 999);
    if (dbError) return NextResponse.json({ error: "Não foi possível consultar suas MYRAs." }, { status: 500 });
    const entries = data ?? [];
    balance += entries.reduce((sum, entry) => sum + entry.amount, 0);
    if (offset === 0) recent.push(...entries.slice(0, 10));
    if (entries.length < 1000) break;
  }
  return NextResponse.json({
    balance,
    recent,
    unit: "MYRA",
    monetaryValue: false,
  }, { headers: { "Cache-Control": "private, no-store" } });
}
