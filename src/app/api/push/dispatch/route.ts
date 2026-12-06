import { NextResponse } from "next/server";
import { timingSafeEqual } from "node:crypto";
import { createSupabaseAdmin } from "@/lib/supabase/admin";
import { isPhysicalPlace, leaveBy, prepChecklist } from "@/lib/concierge/day";
import { pushConfigured, sendPush, type PushSubscription } from "@/lib/push/web-push";

const headers = { "Cache-Control": "no-store" };
const SP = 3 * 3_600_000; // São Paulo, UTC-03:00
const hhmm = (iso: string) => new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo", hour: "2-digit", minute: "2-digit" }).format(new Date(iso));

function authorized(request: Request): boolean {
  const secret = process.env.PUSH_CRON_SECRET ?? "";
  const given = (request.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "");
  if (secret.length < 32 || given.length !== secret.length) return false;
  return timingSafeEqual(Buffer.from(given), Buffer.from(secret));
}

type Sub = PushSubscription & { id: string; owner_id: string; failure_count: number };

/**
 * Called every 5 minutes by the database scheduler (pg_cron + pg_net).
 * Sends "hora de sair" 10 min before the departure time, and "prepare-se" for tomorrow at 19h (São Paulo).
 * Each notice is logged once per person (myryra_push_log primary key) before sending.
 */
export async function POST(request: Request) {
  if (!authorized(request)) return NextResponse.json({ error: "Não autorizado." }, { status: 401, headers });
  if (!pushConfigured()) return NextResponse.json({ skipped: "not_configured" }, { headers });
  const admin = createSupabaseAdmin();
  const now = new Date();
  const { data: subsData } = await admin.from("myryra_push_subscriptions").select("id,owner_id,endpoint,p256dh,auth,failure_count").limit(5000);
  const subs = (subsData ?? []) as Sub[];
  if (!subs.length) return NextResponse.json({ sent: 0 }, { headers });
  const owners = [...new Set(subs.map(s => s.owner_id))];

  const localNow = new Date(now.getTime() - SP);
  const prepTime = localNow.getUTCHours() === 19;
  const tomorrow = new Date(localNow.getTime() + 86_400_000).toISOString().slice(0, 10);
  const until = prepTime ? new Date(tomorrow + "T23:59:59-03:00") : new Date(now.getTime() + 5 * 3_600_000);

  const [{ data: events }, { data: tastes }] = await Promise.all([
    admin.from("events").select("id,user_id,title,starts_at,location,notes").in("user_id", owners).is("deleted_at", null)
      .gte("starts_at", now.toISOString()).lte("starts_at", until.toISOString()).order("starts_at").limit(5000),
    admin.from("myryra_user_tastes").select("owner_id,tastes").in("owner_id", owners),
  ]);
  const tasteBy = new Map((tastes ?? []).map(t => [t.owner_id as string, (t.tastes ?? {}) as { transport?: string; travelMinutes?: number }]));

  const notices: { owner: string; kind: "leave" | "prep"; ref: string; title: string; body: string; tag: string }[] = [];
  const prepDone = new Set<string>();
  for (const e of events ?? []) {
    const t = tasteBy.get(e.user_id) ?? {};
    if (isPhysicalPlace(e.location) && new Date(e.starts_at).getTime() - now.getTime() <= 5 * 3_600_000) {
      const { leaveAtIso } = leaveBy(e.starts_at, t.transport, t.travelMinutes);
      const leaveAt = new Date(leaveAtIso).getTime();
      if (now.getTime() >= leaveAt - 10 * 60_000 && now.getTime() < leaveAt + 10 * 60_000)
        notices.push({ owner: e.user_id, kind: "leave", ref: e.id, title: `Hora de sair · ${e.title}`.slice(0, 80), body: `Saia às ${hhmm(leaveAtIso)} para chegar às ${hhmm(e.starts_at)}. Toque para chamar o Uber ou ver a rota.`, tag: "leave-" + e.id });
    }
    if (prepTime && !prepDone.has(e.user_id) && e.starts_at >= tomorrow + "T03:00:00" && prepChecklist(e.title, e.notes).length) {
      prepDone.add(e.user_id);
      notices.push({ owner: e.user_id, kind: "prep", ref: tomorrow, title: "Amanhã: prepare-se", body: `${e.title} às ${hhmm(e.starts_at)}. Toque para ver o que levar.`, tag: "prep-" + tomorrow });
    }
  }

  let sent = 0, removed = 0;
  for (const n of notices) {
    // log first: a notice is never sent twice, even if two runs overlap
    const { error } = await admin.from("myryra_push_log").insert({ owner_id: n.owner, kind: n.kind, ref: n.ref });
    if (error) continue;
    for (const s of subs.filter(x => x.owner_id === n.owner)) {
      try {
        const r = await sendPush(s, { title: n.title, body: n.body, url: "/hoje", tag: n.tag });
        if (r.ok) { sent++; await admin.from("myryra_push_subscriptions").update({ last_sent_at: now.toISOString(), failure_count: 0 }).eq("id", s.id); }
        else if (r.gone || s.failure_count >= 9) { removed++; await admin.from("myryra_push_subscriptions").delete().eq("id", s.id); }
        else await admin.from("myryra_push_subscriptions").update({ failure_count: s.failure_count + 1 }).eq("id", s.id);
      } catch { /* network error: try next device */ }
    }
  }
  return NextResponse.json({ notices: notices.length, sent, removed }, { headers });
}
