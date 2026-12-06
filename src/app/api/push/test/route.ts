import { NextResponse } from "next/server";
import { noStore, requireUser } from "@/lib/supabase/route-auth";
import { createSupabaseAdmin } from "@/lib/supabase/admin";
import { pushConfigured, sendPush } from "@/lib/push/web-push";

/** Sends a test notice to the signed-in person's devices (max once per minute). */
export async function POST() {
  const auth = await requireUser();
  if ("response" in auth) return auth.response;
  if (!pushConfigured()) return NextResponse.json({ error: "Avisos ainda não configurados." }, { status: 503, headers: noStore });
  const admin = createSupabaseAdmin();
  const minute = new Date().toISOString().slice(0, 16);
  const { error: logError } = await admin.from("myryra_push_log").insert({ owner_id: auth.user.id, kind: "test", ref: minute });
  if (logError) return NextResponse.json({ error: "Aguarde um minuto para testar de novo." }, { status: 429, headers: noStore });
  const { data: subs } = await admin.from("myryra_push_subscriptions").select("id,endpoint,p256dh,auth").eq("owner_id", auth.user.id).limit(10);
  let delivered = 0;
  for (const s of subs ?? []) {
    try {
      const r = await sendPush(s, { title: "MIKA ✓", body: "Tudo certo! Os avisos da MIKA vão chegar neste aparelho.", tag: "test" }, 600);
      if (r.ok) delivered++;
      if (r.gone) await admin.from("myryra_push_subscriptions").delete().eq("id", s.id);
    } catch { /* next device */ }
  }
  return NextResponse.json({ devices: subs?.length ?? 0, delivered }, { headers: noStore });
}
