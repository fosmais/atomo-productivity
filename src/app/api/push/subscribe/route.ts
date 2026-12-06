import { NextResponse } from "next/server";
import { noStore, readSmallJson, requireUser } from "@/lib/supabase/route-auth";
import { isAllowedEndpoint } from "@/lib/push/web-push";

const KEY = /^[A-Za-z0-9_-]+$/;

/** Saves this device for MIKA notices. Only known push services are accepted. */
export async function POST(request: Request) {
  const auth = await requireUser();
  if ("response" in auth) return auth.response;
  const body = await readSmallJson(request, 2048);
  if (body instanceof NextResponse) return body;
  const endpoint = typeof body.endpoint === "string" ? body.endpoint : "";
  const keys = (body.keys && typeof body.keys === "object" ? body.keys : {}) as Record<string, unknown>;
  const p256dh = typeof keys.p256dh === "string" ? keys.p256dh : "";
  const authKey = typeof keys.auth === "string" ? keys.auth : "";
  if (!isAllowedEndpoint(endpoint) || endpoint.length > 1000 || !KEY.test(p256dh) || !KEY.test(authKey))
    return NextResponse.json({ error: "Este navegador não é compatível com os avisos." }, { status: 400, headers: noStore });
  const { error } = await auth.supabase.rpc("myryra_save_push_subscription", { p_endpoint: endpoint, p_p256dh: p256dh, p_auth: authKey });
  if (error) return NextResponse.json({ error: "Não foi possível ativar os avisos agora." }, { status: 503, headers: noStore });
  return NextResponse.json({ ok: true }, { headers: noStore });
}

/** Turns notices off for this device (or all devices when no endpoint is sent). */
export async function DELETE(request: Request) {
  const auth = await requireUser();
  if ("response" in auth) return auth.response;
  const body = await readSmallJson(request, 2048);
  if (body instanceof NextResponse) return body;
  const endpoint = typeof body.endpoint === "string" ? body.endpoint : null;
  const { error } = await auth.supabase.rpc("myryra_delete_push_subscription", { p_endpoint: endpoint });
  if (error) return NextResponse.json({ error: "Não foi possível desativar agora." }, { status: 503, headers: noStore });
  return NextResponse.json({ ok: true }, { headers: noStore });
}
