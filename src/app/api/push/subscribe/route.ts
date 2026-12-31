import { NextResponse } from "next/server";
import { noStore, readSmallJson, requireUser } from "@/lib/supabase/route-auth";
import { appEndpoint, appTarget } from "@/lib/push/app-device";
import { fcmConfigured } from "@/lib/push/fcm";
import { isAllowedEndpoint } from "@/lib/push/web-push";

const KEY = /^[A-Za-z0-9_-]+$/;

/** Saves this device for MIKA notices. Only known push services are accepted. */
export async function POST(request: Request) {
  const auth = await requireUser();
  if ("response" in auth) return auth.response;
  const body = await readSmallJson(request, 2048);
  if (body instanceof NextResponse) return body;
  // The Android app sends its Firebase id; browsers send an endpoint and keys.
  const app = body.app === undefined ? null : appEndpoint(body.app);
  if (body.app !== undefined && !app) return NextResponse.json({ error: "Este aparelho não é compatível com os avisos." }, { status: 400, headers: noStore });
  const endpoint = app ?? (typeof body.endpoint === "string" ? body.endpoint : "");
  // "Is this device still registered for me?" (RLS: only the person's own rows). The browser alone cannot tell.
  if (body.check === true) {
    if (!endpoint) return NextResponse.json({ known: false, owner: auth.user.id }, { headers: noStore });
    if (endpoint.length > 1000) return NextResponse.json({ error: "Este navegador não é compatível com os avisos." }, { status: 400, headers: noStore });
    const { data, error } = await auth.supabase.from("myryra_push_subscriptions").select("id").eq("endpoint", endpoint).limit(1);
    if (error) return NextResponse.json({ error: "Não foi possível conferir os avisos agora." }, { status: 503, headers: noStore });
    return NextResponse.json({ known: Boolean(data?.length), owner: auth.user.id }, { headers: noStore });
  }
  if (app) {
    // Without the Firebase key nothing would arrive: say so instead of showing "ativo".
    if (!fcmConfigured()) return NextResponse.json({ error: "Os avisos no app ainda não estão disponíveis. Use o e-mail ou o Telegram." }, { status: 503, headers: noStore });
    const { error } = await auth.supabase.rpc("myryra_save_push_subscription", { p_endpoint: app, p_p256dh: null, p_auth: null });
    if (error) return NextResponse.json({ error: "Não foi possível ativar os avisos agora." }, { status: 503, headers: noStore });
    return NextResponse.json({ ok: true, owner: auth.user.id }, { headers: noStore });
  }
  const keys = (body.keys && typeof body.keys === "object" ? body.keys : {}) as Record<string, unknown>;
  const p256dh = typeof keys.p256dh === "string" ? keys.p256dh : "";
  const authKey = typeof keys.auth === "string" ? keys.auth : "";
  if (!isAllowedEndpoint(endpoint) || appTarget(endpoint) || endpoint.length > 1000 || !KEY.test(p256dh) || !KEY.test(authKey))
    return NextResponse.json({ error: "Este navegador não é compatível com os avisos." }, { status: 400, headers: noStore });
  const { error } = await auth.supabase.rpc("myryra_save_push_subscription", { p_endpoint: endpoint, p_p256dh: p256dh, p_auth: authKey });
  if (error) return NextResponse.json({ error: "Não foi possível ativar os avisos agora." }, { status: 503, headers: noStore });
  return NextResponse.json({ ok: true, owner: auth.user.id }, { headers: noStore });
}

/** Turns notices off for this device (or all devices when no endpoint is sent). */
export async function DELETE(request: Request) {
  const auth = await requireUser();
  if ("response" in auth) return auth.response;
  const body = await readSmallJson(request, 2048);
  if (body instanceof NextResponse) return body;
  const app = body.app === undefined ? null : appEndpoint(body.app);
  // A malformed app id must never read as "all devices".
  if (body.app !== undefined && !app) return NextResponse.json({ error: "Não foi possível desativar agora." }, { status: 400, headers: noStore });
  const endpoint = app ?? (typeof body.endpoint === "string" ? body.endpoint : null);
  const { error } = await auth.supabase.rpc("myryra_delete_push_subscription", { p_endpoint: endpoint });
  if (error) return NextResponse.json({ error: "Não foi possível desativar agora." }, { status: 503, headers: noStore });
  return NextResponse.json({ ok: true }, { headers: noStore });
}
