import "server-only";
import { createSupabaseAdmin } from "@/lib/supabase/admin";
import { sendText } from "@/lib/whatsapp/cloud";
import { LIMIT_NOTICE, RESERVE, monthlyLimit, ownerAlert } from "@/lib/whatsapp/quota-rules";

/** Send and count. Counting never stops the reply: a failure here only leaves the total one short. */
export async function sendCounted(to: string, body: string) {
  const ok = await sendText(to, body);
  if (!ok) return false;
  const { data, error } = await createSupabaseAdmin().rpc("myryra_whatsapp_count_sent");
  if (error || typeof data !== "number") { console.error("[whatsapp quota] count failed"); return true; }
  const alert = ownerAlert(data, monthlyLimit(process.env.WHATSAPP_MONTHLY_LIMIT));
  if (alert) await emailOwner(alert).catch(() => console.error("[whatsapp quota] alert failed"));
  return true;
}

/** False when the month is over: nothing is read by the AI or saved, and each person hears it once. */
export async function monthOpen(from: string) {
  const { data, error } = await createSupabaseAdmin().rpc("myryra_whatsapp_gate", { p_wa_id: from, p_limit: monthlyLimit(process.env.WHATSAPP_MONTHLY_LIMIT), p_reserve: RESERVE });
  if (error) { console.error("[whatsapp quota] gate failed"); return true; }
  if (data === "notice") await sendCounted(from, LIMIT_NOTICE);
  return data === "open";
}

async function emailOwner(alert: { subject: string; text: string }) {
  const to = (process.env.MYRYRA_OWNER_EMAILS ?? "").split(",").map(e => e.trim()).filter(e => e.includes("@"));
  if (!process.env.RESEND_API_KEY || !to.length) { console.error("[whatsapp quota] alert not configured"); return; }
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST", headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from: "MYRYRA <support@myryra.com>", to, subject: alert.subject, text: alert.text }),
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) console.error("[whatsapp quota] alert rejected", res.status);
}
