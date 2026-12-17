import { NextResponse } from "next/server";
import { createSupabaseAdmin } from "@/lib/supabase/admin";
import { paddleReady, syncPaddleSubscription, validPaddleSignature } from "@/lib/billing/paddle";

const headers = { "Cache-Control": "no-store" };

/**
 * Paddle notifications. Signature checked first; each event processed once (billing_webhook_events);
 * the subscription is then re-read from Paddle's API, so a replayed or forged body can never grant a plan.
 */
export async function POST(request: Request) {
  if (!paddleReady()) return NextResponse.json({ error: "Webhook indisponível." }, { status: 503, headers });
  if (Number(request.headers.get("content-length") ?? "0") > 262_144) return NextResponse.json({ error: "Evento muito grande." }, { status: 413, headers });
  const raw = await request.text();
  if (raw.length > 262_144) return NextResponse.json({ error: "Evento muito grande." }, { status: 413, headers });
  if (!validPaddleSignature(request.headers.get("paddle-signature"), raw, process.env.PADDLE_NOTIFICATION_WEBHOOK_SECRET ?? "", Date.now()))
    return NextResponse.json({ error: "Assinatura inválida." }, { status: 401, headers });
  let event: { event_id?: unknown; event_type?: unknown; data?: { id?: unknown; subscription_id?: unknown } };
  try { event = JSON.parse(raw); } catch { return NextResponse.json({ error: "JSON inválido." }, { status: 400, headers }); }
  const eventId = typeof event.event_id === "string" && /^evt_[a-z0-9]{20,40}$/.test(event.event_id) ? event.event_id : null;
  const type = typeof event.event_type === "string" ? event.event_type.slice(0, 80) : "";
  if (!eventId || !type) return NextResponse.json({ error: "Evento inválido." }, { status: 400, headers });

  const subscriptionId = type.startsWith("subscription.") ? event.data?.id
    : type.startsWith("transaction.") ? event.data?.subscription_id : null;
  if (typeof subscriptionId !== "string") return NextResponse.json({ ignored: true }, { headers });

  const admin = createSupabaseAdmin();
  const { error: dup } = await admin.from("billing_webhook_events").insert({ provider: "paddle", provider_event_id: eventId, event_type: type });
  if (dup) return NextResponse.json({ duplicate: true }, { headers });
  try {
    const result = await syncPaddleSubscription(subscriptionId);
    await admin.from("billing_webhook_events").update({ processed_at: new Date().toISOString() }).eq("provider", "paddle").eq("provider_event_id", eventId);
    return NextResponse.json({ result }, { headers });
  } catch (cause) {
    // Let Paddle retry: forget the event so the next delivery is processed.
    await admin.from("billing_webhook_events").delete().eq("provider", "paddle").eq("provider_event_id", eventId);
    console.error("[paddle-webhook] sync_failed", { type, reason: cause instanceof Error ? cause.message.slice(0, 80) : "unknown" });
    return NextResponse.json({ error: "Falha temporária." }, { status: 503, headers });
  }
}
