import { NextResponse } from "next/server";
import { noStore, readSmallJson, requireUser, uuidPattern } from "@/lib/supabase/route-auth";
import { MAX_GOAL_CENTS, MAX_LOADED, MAX_STEPS, actionNotes, costOf, minutesOf, slotOf, smallActionOf, summarize, weeklySaving, type StepPlan } from "@/lib/dreams/movement";

// "Sonho em movimento" for one journey.
// GET   steps with their budget and small action, the linked savings goal and the weekly pace.
// PUT   saves up to 30 step plans (budget + small action), owner-only through RLS.
// POST  { action: "goal" }   creates or updates the journey's savings goal (target = budget of open steps).
//       { action: "agenda", missionId, startsAt }   puts the step's small action in the agenda.

type Context = { params: Promise<{ journeyId: string }> };
type Supabase = Extract<Awaited<ReturnType<typeof requireUser>>, { supabase: unknown }>["supabase"];

const todaySP = () => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date());

async function loadJourney(supabase: Supabase, journeyId: string, userId: string) {
  const { data, error } = await supabase.from("myryra_journeys").select("id,title,status,target_date").eq("id", journeyId).eq("owner_id", userId).maybeSingle();
  if (error) return { response: NextResponse.json({ error: "Falha ao verificar a jornada." }, { status: 500, headers: noStore }) };
  if (!data || data.status === "deleted") return { response: NextResponse.json({ error: "Jornada não encontrada." }, { status: 404, headers: noStore }) };
  return { journey: data as { id: string; title: string; status: string; target_date: string | null } };
}

async function loadState(supabase: Supabase, journey: { id: string; target_date: string | null }) {
  const [missions, plans, money] = await Promise.all([
    supabase.from("myryra_journey_missions").select("id,title,status").eq("journey_id", journey.id).order("created_at", { ascending: true }).order("id", { ascending: true }).limit(MAX_LOADED),
    supabase.from("myryra_dream_step_plans").select("mission_id,cost_cents,small_action,action_minutes").eq("journey_id", journey.id).limit(MAX_LOADED),
    supabase.from("myryra_dream_money").select("finance_goal_id").eq("journey_id", journey.id).maybeSingle(),
  ]);
  if (missions.error || plans.error || money.error) throw new Error("load");
  const steps = (missions.data ?? []) as { id: string; title: string; status: string }[];
  const planList: StepPlan[] = (plans.data ?? []).map(p => ({ missionId: p.mission_id as string, costCents: Number(p.cost_cents), smallAction: (p.small_action as string | null) ?? null, actionMinutes: Number(p.action_minutes) }));
  let goal: { id: string; title: string; targetCents: number; savedCents: number } | null = null;
  const goalId = (money.data?.finance_goal_id as string | null) ?? null;
  if (goalId) {
    const { data } = await supabase.from("myryra_finance_goals").select("id,title,target_cents,saved_cents").eq("id", goalId).maybeSingle();
    if (data) goal = { id: data.id as string, title: data.title as string, targetCents: Number(data.target_cents), savedCents: Number(data.saved_cents) };
  }
  const summary = summarize(steps, planList);
  return {
    steps: steps.map(s => ({ ...s, plan: planList.find(p => p.missionId === s.id) ?? null })),
    summary,
    goal,
    weeklyCents: goal ? weeklySaving(goal.targetCents, goal.savedCents, journey.target_date, todaySP()) : null,
    targetDate: journey.target_date,
  };
}

export async function GET(_request: Request, context: Context) {
  const { journeyId } = await context.params;
  if (!uuidPattern.test(journeyId)) return NextResponse.json({ error: "Identificador inválido." }, { status: 400, headers: noStore });
  const auth = await requireUser();
  if ("response" in auth) return auth.response;
  const found = await loadJourney(auth.supabase, journeyId, auth.user.id);
  if ("response" in found) return found.response;
  try { return NextResponse.json(await loadState(auth.supabase, found.journey), { headers: noStore }); }
  catch { return NextResponse.json({ error: "Falha ao carregar o plano." }, { status: 500, headers: noStore }); }
}

export async function PUT(request: Request, context: Context) {
  const { journeyId } = await context.params;
  if (!uuidPattern.test(journeyId)) return NextResponse.json({ error: "Identificador inválido." }, { status: 400, headers: noStore });
  const auth = await requireUser();
  if ("response" in auth) return auth.response;
  const body = await readSmallJson(request, 12_000);
  if (body instanceof NextResponse) return body;
  const found = await loadJourney(auth.supabase, journeyId, auth.user.id);
  if ("response" in found) return found.response;

  const raw = Array.isArray(body.steps) ? body.steps.slice(0, MAX_STEPS + 1) : [];
  if (!raw.length || raw.length > MAX_STEPS) return NextResponse.json({ error: "Envie de 1 a 30 etapas." }, { status: 400, headers: noStore });
  const rows = [];
  for (const item of raw) {
    const s = (item ?? {}) as Record<string, unknown>;
    const missionId = typeof s.missionId === "string" && uuidPattern.test(s.missionId) ? s.missionId : null;
    const cost = costOf(s.costCents);
    const action = s.smallAction === null || s.smallAction === "" ? null : smallActionOf(s.smallAction);
    if (!missionId || cost === null || (s.smallAction && !action)) return NextResponse.json({ error: "Confira o valor e a pequena ação de cada etapa (3 a 120 letras, sem links)." }, { status: 400, headers: noStore });
    rows.push({ mission_id: missionId, journey_id: journeyId, owner_id: auth.user.id, cost_cents: cost, small_action: action, action_minutes: minutesOf(s.actionMinutes), updated_at: new Date().toISOString() });
  }
  const { error } = await auth.supabase.from("myryra_dream_step_plans").upsert(rows, { onConflict: "mission_id" });
  if (error) return NextResponse.json({ error: "Não foi possível salvar. Confira se as etapas são desta jornada." }, { status: 400, headers: noStore });
  try { return NextResponse.json(await loadState(auth.supabase, found.journey), { headers: noStore }); }
  catch { return NextResponse.json({ ok: true }, { headers: noStore }); }
}

export async function POST(request: Request, context: Context) {
  const { journeyId } = await context.params;
  if (!uuidPattern.test(journeyId)) return NextResponse.json({ error: "Identificador inválido." }, { status: 400, headers: noStore });
  const auth = await requireUser();
  if ("response" in auth) return auth.response;
  const body = await readSmallJson(request, 1024);
  if (body instanceof NextResponse) return body;
  const found = await loadJourney(auth.supabase, journeyId, auth.user.id);
  if ("response" in found) return found.response;
  const { supabase, user } = auth;
  const journey = found.journey;

  if (body.action === "goal") {
    let state;
    try { state = await loadState(supabase, journey); } catch { return NextResponse.json({ error: "Falha ao carregar o plano." }, { status: 500, headers: noStore }); }
    const target = state.summary.remainingCents;
    if (target <= 0) return NextResponse.json({ error: "Coloque o custo de pelo menos uma etapa antes de criar o cofrinho." }, { status: 400, headers: noStore });
    if (target > MAX_GOAL_CENTS) return NextResponse.json({ error: "O total passa do limite do cofrinho. Confira os valores das etapas." }, { status: 400, headers: noStore });
    if (state.goal) {
      const { error } = await supabase.from("myryra_finance_goals").update({ target_cents: Math.max(target, state.goal.savedCents) }).eq("id", state.goal.id).eq("user_id", user.id);
      if (error) return NextResponse.json({ error: "Não foi possível atualizar o cofrinho." }, { status: 500, headers: noStore });
    } else {
      const { data, error } = await supabase.from("myryra_finance_goals").insert({ user_id: user.id, title: journey.title.slice(0, 80), target_cents: target, saved_cents: 0 }).select("id").single();
      if (error || !data) return NextResponse.json({ error: "Não foi possível criar o cofrinho." }, { status: 500, headers: noStore });
      const link = await supabase.from("myryra_dream_money").upsert({ journey_id: journeyId, owner_id: user.id, finance_goal_id: data.id, updated_at: new Date().toISOString() }, { onConflict: "journey_id" });
      if (link.error) return NextResponse.json({ error: "Cofrinho criado, mas não consegui ligá-lo à jornada." }, { status: 500, headers: noStore });
    }
    try { return NextResponse.json(await loadState(supabase, journey), { headers: noStore }); }
    catch { return NextResponse.json({ ok: true }, { headers: noStore }); }
  }

  if (body.action === "agenda") {
    const missionId = typeof body.missionId === "string" && uuidPattern.test(body.missionId) ? body.missionId : null;
    const startsAt = slotOf(body.startsAt, new Date());
    if (!missionId || !startsAt) return NextResponse.json({ error: "Escolha um dia e horário nos próximos 60 dias." }, { status: 400, headers: noStore });
    const { data: plan } = await supabase.from("myryra_dream_step_plans").select("small_action,action_minutes").eq("mission_id", missionId).eq("journey_id", journeyId).maybeSingle();
    if (!plan?.small_action) return NextResponse.json({ error: "Salve a pequena ação desta etapa primeiro." }, { status: 400, headers: noStore });
    const notes = actionNotes(journeyId, missionId);
    const { data: existing } = await supabase.from("events").select("id").eq("user_id", user.id).is("deleted_at", null).eq("notes", notes).gte("starts_at", new Date().toISOString()).limit(1);
    if (existing?.length) return NextResponse.json({ error: "Esta pequena ação já está na sua agenda." }, { status: 409, headers: noStore });
    const ends = new Date(startsAt.getTime() + Number(plan.action_minutes) * 60_000);
    const { error } = await supabase.from("events").insert({ user_id: user.id, title: `⚡ ${String(plan.small_action).slice(0, 110)}`, starts_at: startsAt.toISOString(), ends_at: ends.toISOString(), notes, event_type: "appointment", category: "personal", blocks_time: true });
    if (error?.code === "23P01") return NextResponse.json({ error: "Você já tem um compromisso nesse horário. Escolha outro." }, { status: 409, headers: noStore });
    if (error) return NextResponse.json({ error: "Não foi possível pôr na agenda." }, { status: 500, headers: noStore });
    return NextResponse.json({ ok: true, startsAt: startsAt.toISOString() }, { headers: noStore });
  }

  return NextResponse.json({ error: "Ação inválida." }, { status: 400, headers: noStore });
}
