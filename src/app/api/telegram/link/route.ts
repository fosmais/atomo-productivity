import { NextResponse } from "next/server";
import { randomInt } from "node:crypto";
import { noStore, requireUser } from "@/lib/supabase/route-auth";
import { createSupabaseAdmin } from "@/lib/supabase/admin";
import { botUsername, ensureWebhook, telegramConfigured } from "@/lib/telegram/bot";
import { hasUnlimitedAccess } from "@/lib/billing/owner-access";

/** Until TELEGRAM_PUBLIC=true, only owner accounts see and use the bot (safe test in production). */
async function canUse(userId: string) {
  return telegramConfigured() && (process.env.TELEGRAM_PUBLIC === "true" || await hasUnlimitedAccess(userId));
}

/** Is my Telegram connected? (own row via RLS) */
export async function GET() {
  const auth = await requireUser();
  if ("response" in auth) return auth.response;
  const { data } = await auth.supabase.from("myryra_telegram_links").select("chat_id").eq("owner_id", auth.user.id).maybeSingle();
  return NextResponse.json({ available: await canUse(auth.user.id), linked: Boolean(data), bot: botUsername() }, { headers: noStore });
}

/** One-time code (15 min) inside a t.me deep link: tapping Start in Telegram sends "/start <code>", which proves the chat is theirs. */
export async function POST(request: Request) {
  const auth = await requireUser();
  if ("response" in auth) return auth.response;
  const bot = botUsername();
  if (!(await canUse(auth.user.id)) || !bot) return NextResponse.json({ error: "MIKA no Telegram ainda não está disponível." }, { status: 503, headers: noStore });
  // The bot can only answer if Telegram knows our webhook: check (and fix) it right before the person opens the bot.
  await ensureWebhook(new URL(request.url).origin.replace("://myryra.com", "://www.myryra.com"));
  const admin = createSupabaseAdmin();
  for (let attempt = 0; attempt < 3; attempt++) {
    const code = String(randomInt(0, 1_000_000)).padStart(6, "0");
    const { error } = await admin.from("myryra_telegram_link_codes").upsert({ owner_id: auth.user.id, code, expires_at: new Date(Date.now() + 15 * 60_000).toISOString() }, { onConflict: "owner_id" });
    if (!error) return NextResponse.json({ code, url: `https://t.me/${bot}?start=${code}` }, { headers: noStore });
  }
  return NextResponse.json({ error: "Não foi possível gerar o código agora." }, { status: 503, headers: noStore });
}

/** Disconnect. */
export async function DELETE() {
  const auth = await requireUser();
  if ("response" in auth) return auth.response;
  await auth.supabase.from("myryra_telegram_links").delete().eq("owner_id", auth.user.id);
  return NextResponse.json({ ok: true }, { headers: noStore });
}
