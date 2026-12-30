import "server-only";
import type { createSupabaseAdmin } from "@/lib/supabase/admin";
import { pushConfigured, sendPush, type PushSubscription } from "@/lib/push/web-push";
import { sendText as telegramSend, telegramConfigured } from "@/lib/telegram/bot";
import { chatText } from "@/lib/reminders/plan";
import { stepEmail, stepNotice, stepPath } from "@/lib/steps/rules";

type Admin = ReturnType<typeof createSupabaseAdmin>;
type Due = { id: string; owner_id: string; title: string; starts_at: string; email: boolean };

/** Every 5 minutes: tells people about the steps they marked, on every channel they have. Works even when nobody has push. */
export async function runSteps(admin: Admin): Promise<{ due: number; reached: number; emails: number }> {
  const secret = process.env.PUSH_CRON_SECRET ?? "";
  const { data, error } = await admin.rpc("myryra_steps_claim_due", { p_limit: 200 });
  if (error) throw new Error(error.code ?? "claim_failed");
  const due = (data ?? []) as Due[];
  let reached = 0, emails = 0;
  for (const s of due) {
    const n = { ...stepNotice(s.title, s.starts_at), url: stepPath(s.id, secret), tag: "step-" + s.id };
    const [push, chat, mail] = await Promise.all([toDevices(admin, s.owner_id, n), toTelegram(admin, s.owner_id, n), s.email ? toEmail(admin, s, secret) : false]
      .map(p => Promise.resolve(p).catch(() => false)));
    if (mail) emails++;
    if (push || chat || mail) { reached++; await admin.rpc("myryra_step_reached", { p_id: s.id }); }
    else console.error("[steps] not_reached", { email: s.email });
  }
  return { due: due.length, reached, emails };
}

async function toDevices(admin: Admin, owner: string, n: { title: string; body: string; url: string; tag: string }) {
  if (!pushConfigured()) return false;
  const { data } = await admin.from("myryra_push_subscriptions").select("id,endpoint,p256dh,auth").eq("owner_id", owner).limit(10);
  let ok = false;
  for (const d of (data ?? []) as (PushSubscription & { id: string })[]) {
    const r = await sendPush(d, n).catch(() => null);
    if (r?.ok) ok = true;
    else if (r?.gone) await admin.from("myryra_push_subscriptions").delete().eq("id", d.id);
  }
  return ok;
}

async function toTelegram(admin: Admin, owner: string, n: { title: string; body: string; url: string }) {
  if (!telegramConfigured()) return false;
  const { data } = await admin.from("myryra_telegram_links").select("chat_id").eq("owner_id", owner).eq("reminders", true).maybeSingle();
  return data ? telegramSend(data.chat_id as string, chatText(n)) : false;
}

async function toEmail(admin: Admin, s: Due, secret: string) {
  if (!process.env.RESEND_API_KEY || secret.length < 32) return false;
  const { data } = await admin.auth.admin.getUserById(s.owner_id);
  const u = data?.user;
  if (!u?.email || !u.email_confirmed_at) return false;
  const name = typeof u.user_metadata?.full_name === "string" ? u.user_metadata.full_name.trim().split(/\s+/)[0]?.slice(0, 30) ?? "" : "";
  const mail = stepEmail({ id: s.id, title: s.title, startsAt: s.starts_at, firstName: name }, secret);
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST", headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from: "MIKA · MYRYRA <support@myryra.com>", to: [u.email], ...mail }), signal: AbortSignal.timeout(10_000),
  });
  return res.ok;
}
