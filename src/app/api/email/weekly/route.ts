import { NextResponse } from "next/server";
import { timingSafeEqual } from "node:crypto";
import { createSupabaseAdmin } from "@/lib/supabase/admin";
import { unsubscribeToken, weekKey, weeklyEmail, type WeeklyData } from "@/lib/email/weekly";

const headers = { "Cache-Control": "no-store" };
const PER_RUN = 300;

function authorized(request: Request) {
  const secret = process.env.PUSH_CRON_SECRET ?? "";
  const given = (request.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "");
  return secret.length >= 32 && given.length === secret.length && timingSafeEqual(Buffer.from(given), Buffer.from(secret));
}

/**
 * Sunday evening summary, called by the database scheduler. Only people with an active journey and a confirmed
 * e-mail who did not opt out; sent once per week per person (myryra_push_log 'weekly_email'); one-click unsubscribe.
 */
export async function POST(request: Request) {
  if (!authorized(request)) return NextResponse.json({ error: "Não autorizado." }, { status: 401, headers });
  if (process.env.WEEKLY_EMAIL_ENABLED !== "on" || !process.env.RESEND_API_KEY) return NextResponse.json({ skipped: "disabled" }, { headers });
  const admin = createSupabaseAdmin();
  const now = Date.now(), since = new Date(now - 7 * 86_400_000).toISOString(), week = weekKey(now);
  const secret = process.env.PUSH_CRON_SECRET!;

  const { data: active } = await admin.from("myryra_journeys").select("id,owner_id,title").eq("status", "active").limit(10000);
  const journeysBy = new Map<string, { id: string; title: string }[]>();
  for (const j of active ?? []) journeysBy.set(j.owner_id as string, [...(journeysBy.get(j.owner_id as string) ?? []), { id: j.id as string, title: j.title as string }]);
  const { data: already } = await admin.from("myryra_push_log").select("owner_id").eq("kind", "weekly_email").eq("ref", week).limit(10000);
  const done = new Set((already ?? []).map(r => r.owner_id as string));

  let sent = 0;
  for (let page = 1; page <= 20 && sent < PER_RUN; page++) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 200 });
    if (error || !data.users.length) break;
    for (const u of data.users) {
      if (sent >= PER_RUN) break;
      const journeys = journeysBy.get(u.id);
      if (!journeys?.length || done.has(u.id) || !u.email || !u.email_confirmed_at || u.user_metadata?.weekly_email_opt_out === true) continue;
      const { error: logErr } = await admin.from("myryra_push_log").insert({ owner_id: u.id, kind: "weekly_email", ref: week });
      if (logErr) continue; // another run already took this person
      const ids = journeys.map(j => j.id);
      const [{ count: proved }, { data: pending }, { count: lessons }, { count: reviews }, { data: upcoming }] = await Promise.all([
        admin.from("myryra_journey_missions").select("id", { count: "exact", head: true }).in("journey_id", ids).eq("status", "completed").gte("completed_at", since),
        admin.from("myryra_journey_missions").select("journey_id,title,created_at").in("journey_id", ids).neq("status", "completed").order("created_at").limit(30),
        admin.from("mika_teacher_sessions").select("id", { count: "exact", head: true }).eq("owner_id", u.id).gte("created_at", since),
        admin.from("myryra_lesson_reviews").select("id", { count: "exact", head: true }).eq("owner_id", u.id).gte("completed_at", since),
        admin.from("events").select("title,starts_at").eq("user_id", u.id).is("deleted_at", null).gte("starts_at", new Date(now).toISOString()).lte("starts_at", new Date(now + 7 * 86_400_000).toISOString()).order("starts_at").limit(5),
      ]);
      const next = journeys.map(j => ({ journey: j.title, mission: pending?.find(m => m.journey_id === j.id)?.title as string | undefined })).filter((n): n is WeeklyData["next"][number] => Boolean(n.mission));
      const fullName = typeof u.user_metadata?.full_name === "string" ? u.user_metadata.full_name.trim() : "";
      const unsub = `https://www.myryra.com/api/email/weekly/unsubscribe?u=${u.id}&t=${unsubscribeToken(u.id, secret)}`;
      const mail = weeklyEmail({ firstName: fullName.split(/\s+/)[0]?.slice(0, 30) ?? "", proved: proved ?? 0, lessons: lessons ?? 0, reviews: reviews ?? 0, next, upcoming: (upcoming ?? []).map(e => ({ title: e.title as string, startsAt: e.starts_at as string })) }, unsub);
      const ok = await fetch("https://api.resend.com/emails", {
        method: "POST", headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, "Content-Type": "application/json" },
        body: JSON.stringify({ from: "MIKA · MYRYRA <support@myryra.com>", to: [u.email], subject: mail.subject, text: mail.text,
          headers: { "List-Unsubscribe": `<${unsub}>`, "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" } }),
        signal: AbortSignal.timeout(10_000),
      }).then(r => r.ok).catch(() => false);
      if (ok) sent++;
    }
  }
  return NextResponse.json({ sent, week }, { headers });
}
