import { NextResponse } from "next/server";
import { noStore, readSmallJson, requireUser } from "@/lib/supabase/route-auth";
import { createSupabaseAdmin } from "@/lib/supabase/admin";
import { getUserEntitlements } from "@/lib/billing/entitlements";
import { planLimitsEnforced } from "@/lib/billing/plan-limits";
import { CUSTOM_TEMPLATE, MAX_CUSTOM_ROUTINES, parseCustomRoutine, parseRoutineInput, ROUTINE_LIMITS, SMART_DEFAULT_LIMIT, SMART_LIMITS } from "@/lib/routines/templates";
import { phraseRisk } from "@/lib/companion/safety";

async function routineLimit(userId: string): Promise<number | null> {
  if (!planLimitsEnforced()) return null;
  const ent = await getUserEntitlements(userId);
  return ROUTINE_LIMITS[ent.planId];
}

/** The person's routines and "o que a MIKA fez por você" (last runs). Read through RLS. */
export async function GET() {
  const auth = await requireUser();
  if ("response" in auth) return auth.response;
  const { supabase, user } = auth;
  const [{ data: routines, error }, { data: runs }] = await Promise.all([
    supabase.from("myryra_routines").select("id,template,enabled,hour,weekday,title,message,mode").eq("owner_id", user.id).order("created_at").limit(30),
    supabase.from("myryra_routine_runs").select("routine_id,run_date,summary,detail,created_at").eq("owner_id", user.id).order("created_at", { ascending: false }).limit(15),
  ]);
  if (error) return NextResponse.json({ error: "Indisponível." }, { status: 503, headers: noStore });
  let limit: number | null = null;
  try { limit = await routineLimit(user.id); } catch { limit = null; }
  return NextResponse.json({ routines: routines ?? [], runs: runs ?? [], limit }, { headers: noStore });
}

const ROW = "id,template,enabled,hour,weekday,title,message,mode";
const uuid = (v: unknown) => typeof v === "string" && /^[0-9a-f-]{36}$/i.test(v) ? v : null;

/**
 * Turn a ready routine on/off or change its time, or create/edit a custom one (own name and message,
 * also created by the MIKA when the person asks for an "agente"). Writes go through the server so the plan limit holds.
 */
export async function POST(request: Request) {
  const auth = await requireUser();
  if ("response" in auth) return auth.response;
  const body = await readSmallJson(request, 800);
  if (body instanceof NextResponse) return body;
  const custom = body.template === CUSTOM_TEMPLATE;
  const input = custom ? parseCustomRoutine(body) : parseRoutineInput(body);
  if ("error" in input) return NextResponse.json({ error: input.error }, { status: 400, headers: noStore });
  const { user } = auth;
  const admin = createSupabaseAdmin();
  const template = custom ? CUSTOM_TEMPLATE : (input as Extract<ReturnType<typeof parseRoutineInput>, { template: unknown }>).template.id;

  // The row this request changes, if it exists (a custom routine by id; a ready one by template).
  let existing: string | null = null;
  if (custom) {
    const id = uuid(body.id);
    if (id) {
      const { data } = await admin.from("myryra_routines").select("id").eq("id", id).eq("owner_id", user.id).eq("template", CUSTOM_TEMPLATE).maybeSingle();
      if (!data) return NextResponse.json({ error: "Rotina não encontrada." }, { status: 404, headers: noStore });
      existing = data.id as string;
    } else {
      const { count } = await admin.from("myryra_routines").select("id", { count: "exact", head: true }).eq("owner_id", user.id).eq("template", CUSTOM_TEMPLATE);
      if ((count ?? 0) >= MAX_CUSTOM_ROUTINES) return NextResponse.json({ error: `Você já tem ${MAX_CUSTOM_ROUTINES} rotinas suas. Apague uma para criar outra.` }, { status: 409, headers: noStore });
    }
  } else {
    const { data } = await admin.from("myryra_routines").select("id").eq("owner_id", user.id).eq("template", template).maybeSingle();
    existing = (data?.id as string | undefined) ?? null;
  }

  const smart = custom && (input as { mode: string }).mode === "inteligente";
  if (smart && phraseRisk((input as { message: string }).message)) return NextResponse.json({ error: "Não consigo criar essa rotina. Se estiver passando por um momento difícil, fale com o CVV no 188, a qualquer hora." }, { status: 400, headers: noStore });
  if (smart && input.enabled) {
    // Smart routines cost one AI call per run: always capped, by plan when plan limits are on.
    let cap = SMART_DEFAULT_LIMIT;
    try { const ent = await getUserEntitlements(user.id); cap = planLimitsEnforced() || ent.planId === "premium" ? SMART_LIMITS[ent.planId] : SMART_DEFAULT_LIMIT; }
    catch { return NextResponse.json({ error: "Não foi possível verificar seu plano agora." }, { status: 503, headers: noStore }); }
    let q = admin.from("myryra_routines").select("id", { count: "exact", head: true }).eq("owner_id", user.id).eq("enabled", true).eq("mode", "inteligente");
    if (existing) q = q.neq("id", existing);
    const { count } = await q;
    if ((count ?? 0) >= cap) return NextResponse.json({
      error: `Seu plano permite ${cap} rotina${cap > 1 ? "s" : ""} inteligente${cap > 1 ? "s" : ""} ligada${cap > 1 ? "s" : ""}. Desligue uma ou conheça os planos.`, code: "PLAN_LIMIT_ROUTINES", upgradeUrl: "/planos",
    }, { status: 403, headers: noStore });
  }
  if (input.enabled) {
    let limit: number | null;
    try { limit = await routineLimit(user.id); } catch { return NextResponse.json({ error: "Não foi possível verificar seu plano agora." }, { status: 503, headers: noStore }); }
    if (limit !== null) {
      let q = admin.from("myryra_routines").select("id", { count: "exact", head: true }).eq("owner_id", user.id).eq("enabled", true);
      if (existing) q = q.neq("id", existing);
      const { count, error } = await q;
      if (error) return NextResponse.json({ error: "Indisponível." }, { status: 503, headers: noStore });
      if ((count ?? 0) >= limit) return NextResponse.json({
        error: `Seu plano permite ${limit} rotinas ligadas. Desligue uma ou conheça os planos para ligar mais.`, code: "PLAN_LIMIT_ROUTINES", upgradeUrl: "/planos",
      }, { status: 403, headers: noStore });
    }
  }
  const row = {
    owner_id: user.id, template, enabled: input.enabled, hour: input.hour, weekday: input.weekday, updated_at: new Date().toISOString(),
    ...(custom ? { title: (input as { title: string }).title, message: (input as { message: string }).message, mode: (input as { mode: string }).mode } : {}),
  };
  const { data, error } = existing
    ? await admin.from("myryra_routines").update(row).eq("id", existing).eq("owner_id", user.id).select(ROW).single()
    : await admin.from("myryra_routines").insert(row).select(ROW).single();
  if (error || !data) return NextResponse.json({ error: "Não foi possível salvar agora." }, { status: 503, headers: noStore });
  return NextResponse.json({ routine: data }, { headers: noStore });
}

/** Delete one of the person's own custom routines (its history goes with it). */
export async function DELETE(request: Request) {
  const auth = await requireUser();
  if ("response" in auth) return auth.response;
  const body = await readSmallJson(request, 200);
  if (body instanceof NextResponse) return body;
  const id = uuid(body.id);
  if (!id) return NextResponse.json({ error: "Rotina inválida." }, { status: 400, headers: noStore });
  const { error } = await createSupabaseAdmin().from("myryra_routines").delete().eq("id", id).eq("owner_id", auth.user.id).eq("template", CUSTOM_TEMPLATE);
  if (error) return NextResponse.json({ error: "Não foi possível apagar agora." }, { status: 503, headers: noStore });
  return NextResponse.json({ ok: true }, { headers: noStore });
}
