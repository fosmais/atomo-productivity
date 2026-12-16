import { NextResponse, after } from "next/server";
import { downloadFile, parseUpdate, sendText, telegramConfigured, validSecret } from "@/lib/telegram/bot";
import { handleChatMessage, type Channel } from "@/lib/mika-chat/core";

const TELEGRAM: Channel = {
  name: "Telegram",
  tables: { links: "myryra_telegram_links", codes: "myryra_telegram_link_codes", messages: "myryra_telegram_messages", idCol: "chat_id", msgIdCol: "message_key" },
  send: sendText,
  download: downloadFile,
};

/** Telegram updates. The secret header is checked first; answered after the 200 so Telegram never retries for slowness. */
export async function POST(request: Request) {
  if (!telegramConfigured()) return new Response("not configured", { status: 503 });
  if (!validSecret(request.headers.get("x-telegram-bot-api-secret-token"))) return new Response("forbidden", { status: 401 });
  const raw = await request.text();
  if (raw.length > 100_000) return new Response("too large", { status: 413 });
  let payload: unknown;
  try { payload = JSON.parse(raw); } catch { return new Response("bad json", { status: 400 }); }
  const messages = parseUpdate(payload);
  if (messages.length) after(async () => { for (const m of messages) await handleChatMessage(TELEGRAM, m).catch(() => undefined); });
  return NextResponse.json({ ok: true });
}
