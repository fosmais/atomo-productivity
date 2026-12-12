import { NextResponse } from "next/server";
import { noStore, readSmallJson, requireUser } from "@/lib/supabase/route-auth";
import { createSupabaseAdmin } from "@/lib/supabase/admin";
import { getUserEntitlements } from "@/lib/billing/entitlements";
import { planLimitsEnforced } from "@/lib/billing/plan-limits";
import { parseRoutineInput, ROUTINE_LIMITS } from "@/lib/routines/templates";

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
    supabase.from("myryra_routines").select("id,template,enabled,hour,weekday").eq("owner_id", user.id).limit(20),
    supabase.from("myryra_routine_runs").select("routine_id,run_date,summary,created_at").eq("owner_id", user.id).order("created_at", { ascending: false }).limit(15),
  ]);
  if (error) return NextResponse.json({ error: "Indisponível." }, { status: 503, headers: noStore });
  let limit: number | null = null;
  try { limit = await routineLimit(user.id); } catch { limit = null; }
  return NextResponse.json({ routines: routines ?? [], runs: runs ?? [], limit }, { headers: noStore });
}

/** Turn a routine on/off or change its time. Writes go through the server so the plan limit holds. */
export async function POST(request: Request) {
  const auth = await requireUser();
  if ("response" in auth) return auth.response;
  const body = await readSmallJson(request, 300);
  if (body instanceof NextResponse) return body;
  const input = parseRoutineInput(body);
  if ("error" in input) return NextResponse.json({ error: input.error }, { status: 400, headers: noStore });
  const { user } = auth;
  const admin = createSupabaseAdmin();

  if (input.enabled) {
    let limit: number | null;
    try { limit = await routineLimit(user.id); } catch { return NextResponse.json({ error: "Não foi possível verificar seu plano agora." }, { status: 503, headers: noStore }); }
    if (limit !== null) {
      const { count, error } = await admin.from("myryra_routines").select("id", { count: "exact", head: true })
        .eq("owner_id", user.id).eq("enabled", true).neq("template", input.template.id);
      if (error) return NextResponse.json({ error: "Indisponível." }, { status: 503, headers: noStore });
      if ((count ?? 0) >= limit) return NextResponse.json({
        error: `Seu plano permite ${limit} rotinas ligadas. Desligue uma ou conheça os planos para ligar todas.`, code: "PLAN_LIMIT_ROUTINES", upgradeUrl: "/planos",
      }, { status: 403, headers: noStore });
    }
  }
  const { data, error } = await admin.from("myryra_routines").upsert({
    owner_id: user.id, template: input.template.id, enabled: input.enabled, hour: input.hour, weekday: input.weekday, updated_at: new Date().toISOString(),
  }, { onConflict: "owner_id,template" }).select("id,template,enabled,hour,weekday").single();
  if (error || !data) return NextResponse.json({ error: "Não foi possível salvar agora." }, { status: 503, headers: noStore });
  return NextResponse.json({ routine: data }, { headers: noStore });
}
