import { NextResponse } from "next/server";
import { noStore, requireUser } from "@/lib/supabase/route-auth";
import { hasUnlimitedAccess } from "@/lib/billing/owner-access";
import { registerWebhook, telegramConfigured, webhookStatus } from "@/lib/telegram/bot";

/** Owner-only, one click: tells Telegram where our webhook is. The token and secret never leave the server. */
export async function POST(request: Request) {
  const auth = await requireUser();
  if ("response" in auth) return auth.response;
  if (!(await hasUnlimitedAccess(auth.user.id))) return NextResponse.json({ error: "Não encontrado." }, { status: 404, headers: noStore });
  if (!telegramConfigured()) return NextResponse.json({ error: "Faltam TELEGRAM_BOT_TOKEN, TELEGRAM_WEBHOOK_SECRET ou TELEGRAM_BOT_USERNAME na Vercel." }, { status: 503, headers: noStore });
  const origin = new URL(request.url).origin;
  if (!/^https:\/\//.test(origin)) return NextResponse.json({ error: "Use o endereço https do site." }, { status: 400, headers: noStore });
  const result = await registerWebhook(`${origin}/api/telegram/webhook`);
  return NextResponse.json(result, { status: result.ok ? 200 : 502, headers: noStore });
}

/** Owner-only status: valid settings (yes/no) and the webhook as Telegram sees it. Never returns the token or the secret. */
export async function GET() {
  const auth = await requireUser();
  if ("response" in auth) return auth.response;
  if (!(await hasUnlimitedAccess(auth.user.id))) return NextResponse.json({ error: "Não encontrado." }, { status: 404, headers: noStore });
  return NextResponse.json(await webhookStatus(), { headers: noStore });
}
