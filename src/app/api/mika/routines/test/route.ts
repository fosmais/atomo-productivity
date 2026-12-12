import { NextResponse } from "next/server";
import { noStore, readSmallJson, requireUser } from "@/lib/supabase/route-auth";
import { createSupabaseAdmin } from "@/lib/supabase/admin";
import { pushConfigured, sendPush } from "@/lib/push/web-push";
import { templateById } from "@/lib/routines/templates";
import { runSmartRoutine } from "@/lib/routines/smart";

export const maxDuration = 30;

/**
 * "Testar agora": sends one of the person's routines to their own devices right away, so they see
 * exactly what will arrive at the scheduled time. Max once per minute (shares the push "test" log).
 */
export async function POST(request: Request) {
  const auth = await requireUser();
  if ("response" in auth) return auth.response;
  const body = await readSmallJson(request, 200);
  if (body instanceof NextResponse) return body;
  const id = typeof body.id === "string" && /^[0-9a-f-]{36}$/i.test(body.id) ? body.id : null;
  if (!id) return NextResponse.json({ error: "Rotina inválida." }, { status: 400, headers: noStore });
  if (!pushConfigured()) return NextResponse.json({ error: "Avisos ainda não configurados." }, { status: 503, headers: noStore });
  const admin = createSupabaseAdmin();
  const { data: r } = await admin.from("myryra_routines").select("template,title,message,mode").eq("id", id).eq("owner_id", auth.user.id).maybeSingle();
  if (!r) return NextResponse.json({ error: "Rotina não encontrada." }, { status: 404, headers: noStore });
  const t = templateById(String(r.template));
  const smart = r.template === "personalizada" && r.mode === "inteligente";
  const notice = smart ? null : r.template === "personalizada"
    ? { title: `🤖 ${String(r.title).slice(0, 60)}`, body: String(r.message).slice(0, 200) }
    : { title: `${t?.emoji ?? "🤖"} ${t?.title ?? "Rotina"} (teste)`, body: t?.description ?? "" };
  const { data: subs } = await admin.from("myryra_push_subscriptions").select("id,endpoint,p256dh,auth").eq("owner_id", auth.user.id).limit(10);
  // A smart routine is shown on the page even without a device; a plain reminder needs one.
  if (!subs?.length && !smart) return NextResponse.json({ error: "Ligue os avisos neste aparelho para receber as rotinas.", code: "NO_DEVICE" }, { status: 409, headers: noStore });
  const { error: logError } = await admin.from("myryra_push_log").insert({ owner_id: auth.user.id, kind: "test", ref: new Date().toISOString().slice(0, 16) });
  if (logError) return NextResponse.json({ error: "Aguarde um minuto para testar de novo." }, { status: 429, headers: noStore });
  let message = notice, detail: string | null = null;
  if (smart) {
    const out = await runSmartRoutine(admin, auth.user.id, String(r.message ?? ""), Date.now());
    if (!out) return NextResponse.json({ error: "A MIKA não conseguiu preparar agora. Tente de novo em instantes." }, { status: 503, headers: noStore });
    message = { title: `✨ ${String(r.title).slice(0, 60)} (teste)`, body: out.notification };
    detail = out.detail;
  }
  if (!message) return NextResponse.json({ error: "Rotina inválida." }, { status: 400, headers: noStore });
  let delivered = 0;
  for (const s of subs ?? []) {
    try {
      const res = await sendPush(s, { ...message, tag: "routine-test", url: "/rotinas" }, 600);
      if (res.ok) delivered++;
      if (res.gone) await admin.from("myryra_push_subscriptions").delete().eq("id", s.id);
    } catch { /* next device */ }
  }
  return NextResponse.json({ devices: subs?.length ?? 0, delivered, preview: message, detail }, { headers: noStore });
}
