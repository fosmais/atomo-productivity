import { NextResponse, after } from "next/server";
import { downloadMedia, parseInbound, validSignature, whatsappConfigured } from "@/lib/whatsapp/cloud";
import { monthOpen, sendCounted } from "@/lib/whatsapp/quota";
import { handleChatMessage, type Channel } from "@/lib/mika-chat/core";

const WHATSAPP: Channel = {
  name: "WhatsApp",
  tables: { links: "myryra_whatsapp_links", codes: "myryra_whatsapp_link_codes", messages: "myryra_whatsapp_messages", idCol: "wa_id", msgIdCol: "wa_message_id" },
  send: sendCounted,
  download: downloadMedia,
  gate: monthOpen,
  focused: true,
};

/** Meta's one-time webhook check. */
export async function GET(request: Request) {
  const url = new URL(request.url);
  const expected = process.env.WHATSAPP_VERIFY_TOKEN;
  if (expected && url.searchParams.get("hub.mode") === "subscribe" && url.searchParams.get("hub.verify_token") === expected) {
    return new Response(url.searchParams.get("hub.challenge") ?? "", { status: 200, headers: { "Content-Type": "text/plain" } });
  }
  return new Response("forbidden", { status: 403 });
}

/** Inbound messages. Signature checked on the raw body; answered after the 200 so Meta never retries for slowness. */
export async function POST(request: Request) {
  if (!whatsappConfigured()) return new Response("not configured", { status: 503 });
  const raw = await request.text();
  if (raw.length > 200_000 || !validSignature(raw, request.headers.get("x-hub-signature-256"), process.env.WHATSAPP_APP_SECRET!)) {
    return new Response("invalid signature", { status: 401 });
  }
  let payload: unknown;
  try { payload = JSON.parse(raw); } catch { return new Response("bad json", { status: 400 }); }
  const messages = parseInbound(payload).slice(0, 5);
  if (messages.length) after(async () => { for (const m of messages) await handleChatMessage(WHATSAPP, m).catch(() => undefined); });
  return NextResponse.json({ ok: true });
}

