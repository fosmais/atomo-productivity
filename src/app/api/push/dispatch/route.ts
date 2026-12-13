import { NextResponse } from "next/server";
import { planPriceCents } from "@/lib/billing/plans";
import { timingSafeEqual } from "node:crypto";
import { createSupabaseAdmin } from "@/lib/supabase/admin";
import { isPhysicalPlace, leaveBy, prepChecklist } from "@/lib/concierge/day";
import { pushConfigured, sendPush, type PushSubscription } from "@/lib/push/web-push";
import { idleDays, isComeback, reschedulePlan, spDate } from "@/lib/engagement/momentum";
import { runRoutines, type RoutineNotice } from "@/lib/routines/run";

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

export const maxDuration = 60;

/**
 * Called every 5 minutes by the database scheduler (pg_cron + pg_net).
 * Sends "hora de sair" 10 min before the departure time, "prepare-se" for tomorrow at 19h, scheduled lessons
 * ~15 min before they start and due reviews at 9h (São Paulo).
 * Each notice is logged once per person (myryra_push_log primary key) before sending.
 */
export async function POST(request: Request) {
  if (!authorized(request)) return NextResponse.json({ error: "Não autorizado." }, { status: 401, headers });
  const admin = createSupabaseAdmin();
  const now = new Date();
  // Piloto automático (5h, São Paulo): overdue pending missions of journeys with autopilot on
  // move forward, one per day from today. Independent of push; idempotent across the 5-min runs.
  let rescheduled = 0;
  if (new Date(now.getTime() - SP).getUTCHours() === 5) {
    try { rescheduled = await runMissionAutopilot(admin, now.getTime()); } catch { rescheduled = -1; }
  }
  // Rotinas da MIKA: run even without push (e.g. "Montar minha semana" creates tasks); notices go out below.
  let routineNotices: RoutineNotice[] = [], routines = 0;
  try { const r = await runRoutines(admin, now.getTime()); routineNotices = r.notices; routines = r.ran; } catch { routines = -1; }
  if (!pushConfigured()) return NextResponse.json({ skipped: "not_configured", rescheduled, routines }, { headers });
  const { data: subsData } = await admin.from("myryra_push_subscriptions").select("id,owner_id,endpoint,p256dh,auth,failure_count").limit(5000);
  const subs = (subsData ?? []) as Sub[];
  if (!subs.length) return NextResponse.json({ rescheduled, routines, sent: 0 }, { headers });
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

  const notices: { owner: string; kind: "leave" | "prep" | "review" | "buddy_nudge" | "lesson" | "companion" | "price_check" | "routine" | "trial"; ref: string; title: string; body: string; tag: string; url?: string }[] = [...routineNotices];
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

  // Scheduled lessons (single or "trilha de aulas"): one reminder ~15 minutes before the start.
  const { data: lessons } = await admin.from("mika_teacher_sessions").select("id,owner_id,topic,scheduled_at").in("owner_id", owners)
    .eq("status", "active").gte("scheduled_at", now.toISOString()).lte("scheduled_at", new Date(now.getTime() + 20 * 60_000).toISOString()).limit(2000);
  for (const l of lessons ?? []) notices.push({ owner: l.owner_id as string, kind: "lesson", ref: l.id as string, title: `📚 Aula às ${hhmm(l.scheduled_at as string)}`,
    body: `${String(l.topic).slice(0, 90)}. A MIKA Professora já está te esperando.`, tag: "lesson-" + l.id, url: "/mika-professora" });

  // Spaced reviews (1, 3 and 7 days after a lesson): one reminder at 9h (São Paulo) when something is due.
  if (localNow.getUTCHours() === 9) {
    const today = localNow.toISOString().slice(0, 10);
    const { data: due } = await admin.from("myryra_lesson_reviews").select("owner_id,session_id").in("owner_id", owners)
      .is("completed_at", null).lte("due_at", now.toISOString()).limit(5000);
    const byOwner = new Map<string, number>();
    for (const r of due ?? []) byOwner.set(r.owner_id as string, (byOwner.get(r.owner_id as string) ?? 0) + 1);
    for (const [owner, n] of byOwner) notices.push({ owner, kind: "review", ref: today, title: n === 1 ? "🔁 Hora de revisar" : `🔁 ${n} revisões para hoje`,
      body: "5 minutinhos agora fixam o que você aprendeu com a MIKA. Toque para revisar.", tag: "review-" + today, url: "/mika-professora#revisoes" });
  }

  // Partner nudge (parceiro de compromisso): at 18h, if a followed journey has had no progress for 4+ days,
  // tell the partner once a week so they can send a cheer. Respects the owner's display name choice.
  if (localNow.getUTCHours() === 18) {
    const { data: pairs } = await admin.from("myryra_journey_buddies").select("id,journey_id,buddy_id,display_name,accepted_at")
      .in("buddy_id", owners).is("ended_at", null).not("accepted_at", "is", null).limit(2000);
    const weekRef = (id: string) => `${id}:${Math.floor(now.getTime() / (7 * 86_400_000))}`;
    for (const p of pairs ?? []) {
      if (now.getTime() - Date.parse(p.accepted_at as string) < 4 * 86_400_000) continue;
      const { data: last } = await admin.from("myryra_journey_missions").select("completed_at").eq("journey_id", p.journey_id).eq("status", "completed")
        .order("completed_at", { ascending: false }).limit(1).maybeSingle();
      const { data: journey } = await admin.from("myryra_journeys").select("status").eq("id", p.journey_id).maybeSingle();
      if (journey?.status !== "active") continue;
      const idle = last?.completed_at ? now.getTime() - Date.parse(last.completed_at as string) : now.getTime() - Date.parse(p.accepted_at as string);
      if (idle < 4 * 86_400_000) continue;
      const days = Math.floor(idle / 86_400_000);
      notices.push({ owner: p.buddy_id as string, kind: "buddy_nudge", ref: weekRef(p.id as string).slice(0, 80), title: `💪 ${String(p.display_name).slice(0, 40)} precisa de uma força`,
        body: `Há ${days} dias sem avançar no sonho. Um toque seu pode ser o empurrão que faltava.`, tag: "nudge-" + p.id, url: "/journey#journey-following" });
    }
  }

  // Check-in da MIKA (20h, after the 19h "prepare-se"; no máximo 1 por dia): after 2-10 idle days a gentle "voltar hoje";
  // otherwise, for people who allowed the MIKA to start conversations, a question about the dream.
  if (localNow.getUTCHours() === 20) {
    const today = spDate(now.getTime());
    const { data: journeys } = await admin.from("myryra_journeys").select("id,owner_id,title").in("owner_id", owners).eq("status", "active").limit(5000);
    const { data: profiles } = await admin.from("myryra_companion_profile").select("owner_id,proactive,consented_at,adult_confirmed").in("owner_id", owners).limit(5000);
    const proactive = new Set((profiles ?? []).filter(p => p.proactive !== false && p.consented_at && p.adult_confirmed).map(p => p.owner_id as string));
    const ids = (journeys ?? []).map(j => j.id as string);
    const { data: ms } = ids.length ? await admin.from("myryra_journey_missions").select("journey_id,title,status,due_at,completed_at").in("journey_id", ids).limit(20000) : { data: [] };
    const byOwner = new Map<string, { title: string; done: string[]; next: { title: string; due: number } | null }>();
    const journeyOwner = new Map((journeys ?? []).map(j => [j.id as string, { owner: j.owner_id as string, title: j.title as string }]));
    for (const m of ms ?? []) {
      const j = journeyOwner.get(m.journey_id as string); if (!j) continue;
      const o = byOwner.get(j.owner) ?? { title: j.title, done: [], next: null };
      if (m.completed_at) o.done.push(m.completed_at as string);
      else if (m.status !== "completed") { const due = m.due_at ? Date.parse(m.due_at as string) : Number.MAX_SAFE_INTEGER; if (!o.next || due < o.next.due) o.next = { title: String(m.title), due }; }
      byOwner.set(j.owner, o);
    }
    for (const [owner, o] of byOwner) {
      if (o.done.some(d => spDate(Date.parse(d)) === today)) continue; // already moved today
      const idle = idleDays(o.done, now.getTime());
      const next = o.next ? o.next.title.replace(/^(Semana|Mês) \d+: /, "").slice(0, 90) : null;
      if (isComeback(idle)) {
        notices.push({ owner, kind: "companion", ref: today, title: "💜 Que tal voltar hoje?", body: `Faz ${idle} dias. Uma missão curta já conta${next ? `: ${next}` : "."}`, tag: "checkin-" + today, url: "/hoje" });
      } else if (proactive.has(owner) && next) {
        notices.push({ owner, kind: "companion", ref: today, title: "💬 A MIKA quer saber", body: `Como está "${o.title.slice(0, 40)}"? Próximo passo: ${next}`, tag: "checkin-" + today, url: "/hoje#conversar" });
      }
    }
  }

  // Preço-alvo da viagem: on Wednesdays at 12h (São Paulo), a weekly "confira a passagem" per watch.
  if (localNow.getUTCDay() === 3 && localNow.getUTCHours() === 12) {
    const week = Math.floor(now.getTime() / (7 * 86_400_000));
    const { data: watches } = await admin.from("myryra_price_watches").select("id,owner_id,origin,destination,target_cents").in("owner_id", owners).is("archived_at", null).limit(5000);
    for (const w of watches ?? []) {
      const target = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 }).format(Number(w.target_cents) / 100);
      notices.push({ owner: w.owner_id as string, kind: "price_check", ref: `${w.id}:${week}`.slice(0, 80), title: `✈️ ${String(w.origin).slice(0, 20)} → ${String(w.destination).slice(0, 20)}`,
        body: `Dia de conferir a passagem. Sua meta é ${target}: anote o preço de hoje e veja se baixou.`, tag: "price-" + w.id, url: "/resolve#preco-title" });
    }
  }

  // Teste grátis: 2 dias antes da primeira cobrança, às 10h (São Paulo), um aviso claro com valor e data.
  if (localNow.getUTCHours() === 10) {
    const lastFreeDay = new Date(localNow.getTime() + 86_400_000).toISOString().slice(0, 10); // charge is the day after this
    const { data: trials } = await admin.from("myryra_billing_trials").select("user_id,plan_id,cycle,asaas_subscription_id").eq("trial_ends_on", lastFreeDay).is("reminded_at", null).not("asaas_subscription_id", "is", null).in("user_id", owners).limit(2000);
    for (const t of trials ?? []) {
      const { data: link } = await admin.from("asaas_subscription_links").select("canceled_at").eq("asaas_subscription_id", t.asaas_subscription_id).maybeSingle();
      if (!link || link.canceled_at) continue;
      const value = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(planPriceCents(t.plan_id as "pro" | "premium", t.cycle as "MONTHLY" | "YEARLY") / 100);
      notices.push({ owner: t.user_id as string, kind: "trial", ref: `trial:${lastFreeDay}`, title: "Seu teste grátis termina em 2 dias", body: `Depois de amanhã acontece a primeira cobrança de ${value} no cartão. Para não ser cobrado, cancele em Planos até amanhã.`, tag: "trial-ending", url: "/planos#minha-assinatura" });
      await admin.from("myryra_billing_trials").update({ reminded_at: new Date().toISOString() }).eq("user_id", t.user_id);
    }
  }

  let sent = 0, removed = 0;
  for (const n of notices) {
    // log first: a notice is never sent twice, even if two runs overlap
    const { error } = await admin.from("myryra_push_log").insert({ owner_id: n.owner, kind: n.kind, ref: n.ref });
    if (error) continue;
    for (const s of subs.filter(x => x.owner_id === n.owner)) {
      try {
        const r = await sendPush(s, { title: n.title, body: n.body, url: n.url ?? "/hoje", tag: n.tag });
        if (r.ok) { sent++; await admin.from("myryra_push_subscriptions").update({ last_sent_at: now.toISOString(), failure_count: 0 }).eq("id", s.id); }
        else if (r.gone || s.failure_count >= 9) { removed++; await admin.from("myryra_push_subscriptions").delete().eq("id", s.id); }
        else await admin.from("myryra_push_subscriptions").update({ failure_count: s.failure_count + 1 }).eq("id", s.id);
      } catch { /* network error: try next device */ }
    }
  }
  return NextResponse.json({ rescheduled, routines, notices: notices.length, sent, removed }, { headers });
}


/** Piloto automático das missões: see the 5h block in POST. Returns how many missions moved. */
async function runMissionAutopilot(admin: ReturnType<typeof createSupabaseAdmin>, nowMs: number): Promise<number> {
  const todayStart = Date.parse(spDate(nowMs) + "T03:00:00Z"); // 00:00 in São Paulo
  const { data: journeys, error } = await admin.from("myryra_journeys").select("id").eq("status", "active").eq("autopilot", true).limit(5000);
  if (error || !journeys?.length) return 0;
  const { data: overdue } = await admin.from("myryra_journey_missions").select("id,journey_id,due_at")
    .in("journey_id", journeys.map(j => j.id as string)).neq("status", "completed").is("completed_at", null)
    .not("due_at", "is", null).lt("due_at", new Date(todayStart).toISOString()).limit(10000);
  const byJourney = new Map<string, { id: string; due_at: string }[]>();
  for (const m of overdue ?? []) byJourney.set(m.journey_id as string, [...(byJourney.get(m.journey_id as string) ?? []), { id: m.id as string, due_at: m.due_at as string }]);
  let moved = 0;
  for (const list of byJourney.values()) {
    for (const [id, due] of reschedulePlan(list, nowMs)) {
      const { error: e } = await admin.from("myryra_journey_missions").update({ due_at: due }).eq("id", id).lt("due_at", new Date(todayStart).toISOString());
      if (!e) moved++;
    }
  }
  return moved;
}
