import "server-only";
import type { createSupabaseAdmin } from "@/lib/supabase/admin";
import { idleDays, spDate } from "@/lib/engagement/momentum";
import { isRoutineDue, shouldNudgeIdle, SMART_PER_TICK, type RoutineTemplateId } from "./templates";
import { runSmartRoutine } from "./smart";

type Admin = ReturnType<typeof createSupabaseAdmin>;
export type RoutineNotice = { owner: string; kind: "routine"; ref: string; title: string; body: string; tag: string; url: string };
type Mission = { journey_id: string; title: string; status: string; due_at: string | null; completed_at: string | null };

const SP = 3 * 3_600_000;
const clean = (t: string) => t.replace(/^(Semana|Mês) \d+: /, "").slice(0, 90);
const brl = (cents: number) => new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 }).format(cents / 100);

/**
 * Runs the routines due in this São Paulo hour. Each routine runs at most once per day: the run row
 * (unique routine_id + run_date) is written before any action, so overlapping 5-min calls never repeat it.
 * Deterministic (no AI cost). Returns the push notices to send and how many routines ran.
 */
export async function runRoutines(admin: Admin, nowMs: number): Promise<{ notices: RoutineNotice[]; ran: number }> {
  const localNow = new Date(nowMs - SP);
  const today = spDate(nowMs);
  const { data: due, error } = await admin.from("myryra_routines").select("id,owner_id,template,hour,weekday,title,message,mode")
    .eq("enabled", true).eq("hour", localNow.getUTCHours()).limit(5000);
  if (error || !due?.length) return { notices: [], ran: 0 };
  const routines = due.filter(r => isRoutineDue({ hour: r.hour as number, weekday: r.weekday as number | null }, localNow));
  if (!routines.length) return { notices: [], ran: 0 };

  const owners = [...new Set(routines.map(r => r.owner_id as string))];
  const { data: journeys } = await admin.from("myryra_journeys").select("id,owner_id,title,status").in("owner_id", owners).limit(5000);
  const active = (journeys ?? []).filter(j => j.status === "active");
  const ownerOf = new Map((journeys ?? []).map(j => [j.id as string, j.owner_id as string]));
  const ids = (journeys ?? []).map(j => j.id as string);
  const { data: ms } = ids.length ? await admin.from("myryra_journey_missions").select("journey_id,title,status,due_at,completed_at").in("journey_id", ids).limit(20000) : { data: [] };
  const missionsBy = new Map<string, Mission[]>();
  for (const m of (ms ?? []) as Mission[]) { const o = ownerOf.get(m.journey_id); if (o) missionsBy.set(o, [...(missionsBy.get(o) ?? []), m]); }
  const activeIds = new Set(active.map(j => j.id as string));
  const pendingOf = (owner: string) => (missionsBy.get(owner) ?? []).filter(m => !m.completed_at && m.status !== "completed" && activeIds.has(m.journey_id))
    .sort((a, b) => (a.due_at ? Date.parse(a.due_at) : Infinity) - (b.due_at ? Date.parse(b.due_at) : Infinity));
  const doneOf = (owner: string) => (missionsBy.get(owner) ?? []).map(m => m.completed_at).filter((d): d is string => !!d);

  const notices: RoutineNotice[] = [];
  let ran = 0;
  const smartQueue: typeof routines = []; // the rest are picked up by the next 5-min call this hour
  for (const r of routines) {
    const owner = r.owner_id as string, id = r.id as string;
    if (r.template === "personalizada" && r.mode === "inteligente") { if (smartQueue.length < SMART_PER_TICK) smartQueue.push(r); continue; }
    const out = r.template === "personalizada"
      ? { summary: `Lembrete "${String(r.title ?? "").slice(0, 60)}" enviado.`, notice: { title: `🤖 ${String(r.title ?? "Sua rotina").slice(0, 60)}`, body: String(r.message ?? "").slice(0, 200), url: "/rotinas" } } as Plan
      : await plan(admin, r.template as Exclude<RoutineTemplateId, "personalizada">, owner, nowMs, today, pendingOf(owner), doneOf(owner));
    if (!out) continue;
    const { error: e } = await admin.from("myryra_routine_runs").insert({ routine_id: id, owner_id: owner, run_date: today, summary: out.summary.slice(0, 300) });
    if (e) continue; // already ran today
    if (out.act) { try { await out.act(); } catch { /* the run stays logged; the notice still helps */ } }
    ran++;
    if (out.notice) notices.push({ owner, kind: "routine", ref: `${id}:${today}`.slice(0, 80), tag: "routine-" + (r.template === "personalizada" ? id : r.template), url: "/hoje", ...out.notice });
  }
  // Smart routines: 4 at a time. Today's run is claimed first, so overlapping calls never pay twice;
  // a failed AI run releases the claim and is retried on the next call this hour.
  for (let i = 0; i < smartQueue.length; i += 4) {
    await Promise.all(smartQueue.slice(i, i + 4).map(async r => {
      const owner = r.owner_id as string, id = r.id as string;
      const { data: claim, error: ce } = await admin.from("myryra_routine_runs").insert({ routine_id: id, owner_id: owner, run_date: today, summary: "A MIKA está preparando..." }).select("id").single();
      if (ce || !claim) return;
      const result = await runSmartRoutine(admin, owner, String(r.message ?? ""), nowMs);
      if (!result) { await admin.from("myryra_routine_runs").delete().eq("id", claim.id); return; }
      await admin.from("myryra_routine_runs").update({ summary: result.notification.slice(0, 300), detail: result.detail.slice(0, 1500) }).eq("id", claim.id);
      ran++;
      notices.push({ owner, kind: "routine", ref: `${id}:${today}`.slice(0, 80), tag: "routine-" + id, url: "/rotinas#runs-title", title: `✨ ${String(r.title ?? "Sua rotina").slice(0, 60)}`, body: result.notification });
    }));
  }
  return { notices, ran };
}

type Plan = { summary: string; notice?: { title: string; body: string; url?: string }; act?: () => Promise<void> } | null;

async function plan(admin: Admin, template: Exclude<RoutineTemplateId, "personalizada">, owner: string, nowMs: number, today: string, pending: Mission[], done: string[]): Promise<Plan> {
  const next = pending[0] ? clean(pending[0].title) : null;
  switch (template) {
    case "bom_dia": {
      const todays = pending.filter(m => m.due_at && spDate(Date.parse(m.due_at)) <= today).length;
      const body = todays ? `${todays} missão${todays > 1 ? "ões" : ""} para hoje. Comece por: ${next}` : next ? `Nada marcado para hoje. Quer adiantar? ${next}` : "Que tal escolher um sonho e dar o primeiro passo hoje?";
      return { summary: `Bom dia enviado (${todays} missão(ões) para hoje).`, notice: { title: "☀️ Bom dia! Seu plano de hoje", body, url: next ? "/journey#journey-trail" : "/hoje" } };
    }
    case "fechar_dia": {
      const n = done.filter(d => spDate(Date.parse(d)) === today).length;
      return { summary: `Fechamento do dia: ${n} concluída(s).`, notice: n
        ? { title: "🌙 Dia fechado", body: `Você concluiu ${n} missão${n > 1 ? "ões" : ""} hoje. Isso conta! 💜`, url: "/hoje" }
        : { title: "🌙 Fechando o dia", body: next ? `Ainda dá tempo de uma missão curta: ${next}` : "Descanse bem. Amanhã é um novo passo.", url: next ? "/journey#journey-trail" : "/hoje" } };
    }
    case "resumo_semana": {
      const week = done.filter(d => nowMs - Date.parse(d) < 7 * 86_400_000).length;
      const ahead = pending.filter(m => m.due_at && Date.parse(m.due_at) - nowMs < 7 * 86_400_000).length;
      return { summary: `Resumo: ${week} concluída(s), ${ahead} pela frente.`, notice: { title: "🏁 Sua semana", body: `${week} missão(ões) concluída(s) nos últimos 7 dias. Próximos 7 dias: ${ahead}.`, url: "/retrospectiva" } };
    }
    case "cofrinho": {
      const { data: goals } = await admin.from("myryra_finance_goals").select("title,target_cents,saved_cents").eq("user_id", owner).order("created_at", { ascending: false }).limit(1);
      const g = goals?.[0];
      if (!g) return { summary: "Lembrete do cofrinho (sem cofrinho ainda).", notice: { title: "🐷 Que tal um cofrinho?", body: "Crie um cofrinho para o seu sonho e veja ele enchendo semana a semana.", url: "/hoje#cofrinho" } };
      const pct = Number(g.target_cents) > 0 ? Math.min(100, Math.round(Number(g.saved_cents) * 100 / Number(g.target_cents))) : 0;
      return { summary: `Cofrinho "${String(g.title).slice(0, 40)}": ${pct}%.`, notice: { title: `🐷 ${String(g.title).slice(0, 40)}: ${pct}%`, body: `Você já guardou ${brl(Number(g.saved_cents))} de ${brl(Number(g.target_cents))}. Quanto entrou esta semana?`, url: "/hoje#cofrinho" } };
    }
    case "volta_suave": {
      const idle = idleDays(done, nowMs);
      if (!shouldNudgeIdle(idle)) return null; // nothing to do today: no run is recorded
      return { summary: `Mensagem de retorno após ${idle} dias.`, notice: { title: "💜 Sentimos sua falta", body: `Faz ${idle} dias. Sem cobrança: uma missão curta já conta${next ? `: ${next}` : "."}`, url: "/hoje" } };
    }
    case "estudar":
      return { summary: "Lembrete de estudo enviado.", notice: { title: "📚 Hora de estudar", body: "20 minutos com a MIKA Professora já fazem diferença. Bora?", url: "/mika-professora" } };
    case "pausa":
      return { summary: "Lembrete de pausa enviado.", notice: { title: "💧 Pausa de 2 minutos", body: "Levante, respire fundo três vezes e beba um copo de água.", url: "/hoje" } };
    case "tarefas_semana": {
      const week = pending.filter(m => m.due_at && Date.parse(m.due_at) - nowMs < 7 * 86_400_000).slice(0, 15);
      if (!week.length) return { summary: "Nenhuma missão nos próximos 7 dias: nenhuma lista criada." };
      const label = new Date(nowMs - 3 * 3_600_000).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit", timeZone: "UTC" });
      return {
        summary: `Lista "Semana de ${label}" criada com ${week.length} tarefa(s).`,
        notice: { title: "🗂️ Sua semana está montada", body: `Criei a lista "Semana de ${label}" com ${week.length} tarefa(s) das suas missões.`, url: "/dashboard#vyra-tasks" },
        act: async () => {
          const { data: p, error } = await admin.from("plans").insert({ user_id: owner, title: `Semana de ${label}` }).select("id").single();
          if (error || !p) throw error ?? new Error("plan");
          const { error: te } = await admin.from("tasks").insert(week.map(m => ({ plan_id: p.id, user_id: owner, title: clean(m.title).slice(0, 200) || "Missão", priority: "Média", due_date: m.due_at ? spDate(Date.parse(m.due_at)) : null, completed: false })));
          if (te) { await admin.from("plans").delete().eq("id", p.id).eq("user_id", owner); throw te; }
        },
      };
    }
  }
}
