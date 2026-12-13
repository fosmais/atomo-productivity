import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { hasCurrentLegalAcceptance } from "@/lib/privacy/legal-acceptance";
import { checkActiveJourneyLimit } from "@/lib/billing/plan-limits";

type Context = { params: Promise<{ journeyId: string }> };
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export async function GET(_request: Request, context: Context) {
  const { journeyId } = await context.params;
  if (!uuid.test(journeyId)) return NextResponse.json({ error: "Jornada inválida." }, { status: 400 });
  const supabase = await createClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) return NextResponse.json({ error: "Autenticação necessária." }, { status: 401 });
  const assurance = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
  if (assurance.error || (assurance.data.nextLevel === "aal2" && assurance.data.currentLevel !== "aal2"))
    return NextResponse.json({ error: "Verificação adicional necessária." }, { status: 403 });
  const { data: journey, error: journeyError } = await supabase.from("myryra_journeys")
    .select("id,title,status,target_date").eq("id", journeyId).eq("owner_id", user.id).maybeSingle();
  if (journeyError) return NextResponse.json({ error: "Falha ao consultar jornada." }, { status: 500 });
  if (!journey) return NextResponse.json({ error: "Jornada não encontrada." }, { status: 404 });
  const { data: missions, error: missionsError } = await supabase.from("myryra_journey_missions")
    .select("id,title,status,due_at,completed_at,created_at").eq("journey_id", journeyId)
    .order("created_at", { ascending: true }).limit(104);
  if (missionsError) return NextResponse.json({ error: "Falha ao consultar missões." }, { status: 500 });
  return NextResponse.json({ journey, missions: missions ?? [] }, {
    headers: { "Cache-Control": "private, no-store" },
  });
}

async function changeJourney(request: Request, context: Context, archive: boolean) {
  const { journeyId } = await context.params;
  if (!uuid.test(journeyId)) return NextResponse.json({ error: "Jornada inválida." }, { status: 400 });
  const supabase = await createClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) return NextResponse.json({ error: "Autenticação necessária." }, { status: 401 });
  const assurance = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
  if (assurance.error || (assurance.data.nextLevel === "aal2" && assurance.data.currentLevel !== "aal2"))
    return NextResponse.json({ error: "Verificação adicional necessária." }, { status: 403 });
  const updates: { title?: string; target_date?: string | null; status?: string; updated_at: string } = { updated_at: new Date().toISOString() };
  let restoring = false;
  if (archive) {
    updates.status = "archived";
  } else {
    let body: unknown;
    try { body = await request.json(); } catch { return NextResponse.json({ error: "Dados inválidos." }, { status: 400 }); }
    if (!body || typeof body !== "object" || Array.isArray(body)) return NextResponse.json({ error: "Dados inválidos." }, { status: 400 });
    const data = body as Record<string, unknown>;
    if (data.restore === true) {
      // Lixeira: an archived journey comes back paused; the person resumes it when they want (plan limit applies then).
      updates.status = "paused";
      restoring = true;
    } else if (data.status !== undefined) {
      if (data.status !== "active" && data.status !== "paused")
        return NextResponse.json({ error: "Status inválido." }, { status: 400 });
      if (data.title !== undefined || data.targetDate !== undefined)
        return NextResponse.json({ error: "Atualize o status separadamente dos demais campos." }, { status: 400 });
      if (data.status === "active") {
        try {
          const denial = await checkActiveJourneyLimit(supabase, user.id, journeyId);
          if (denial) return NextResponse.json({ error: denial.error, code: denial.code, upgradeUrl: denial.upgradeUrl }, { status: 403 });
        } catch { return NextResponse.json({ error: "Não foi possível verificar seu plano. Tente de novo." }, { status: 503 }); }
      }
      updates.status = data.status;
    } else {
      if (typeof data.title !== "string" || !data.title.trim() || data.title.trim().length > 120)
        return NextResponse.json({ error: "Informe um nome entre 1 e 120 caracteres." }, { status: 400 });
      updates.title = data.title.trim().replace(/\s+/g, " ");
    }
    if (data.restore !== true && data.targetDate !== undefined) {
      if (data.targetDate !== null && (typeof data.targetDate !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(data.targetDate) ||
        Number.isNaN(Date.parse(data.targetDate + "T12:00:00Z")) ||
        new Date(data.targetDate + "T12:00:00Z").toISOString().slice(0, 10) !== data.targetDate))
        return NextResponse.json({ error: "Data-alvo inválida." }, { status: 400 });
      updates.target_date = data.targetDate;
    }
  }
  // Keep pause and archive available as user controls, even if acceptance is missing.
  // Resume and edit require current legal acceptance only during the flagged rollout.
  if (!archive && updates.status !== "paused" &&
      process.env.MYRYRA_LEGAL_ACCEPTANCE_GATE_ENABLED === "true" &&
      !(await hasCurrentLegalAcceptance(user.id))) {
    return NextResponse.json(
      { error: "Aceite dos documentos legais vigentes necessário.", code: "LEGAL_ACCEPTANCE_REQUIRED" },
      { status: 403, headers: { "Cache-Control": "private, no-store" } },
    );
  }
  const { data, error } = await supabase.from("myryra_journeys").update(updates)
    .eq("id", journeyId).eq("owner_id", user.id)
    .in("status", restoring ? ["archived"] : updates.status === "paused" ? ["active"] : updates.status === "active" ? ["paused"] : ["active", "paused", "completed"])
    .select("id,title,status,target_date").maybeSingle();
  if (error) return NextResponse.json({ error: "Não foi possível atualizar a meta." }, { status: 500 });
  if (!data) return NextResponse.json({ error: "Meta não encontrada ou já excluída." }, { status: 404 });
  return NextResponse.json({ journey: data, archived: archive, restored: restoring, message: archive
    ? "Meta movida para a lixeira. Histórico e MYRAs preservados; você pode restaurar quando quiser."
    : restoring ? "Meta restaurada como pausada. Retome quando quiser."
    : "Meta atualizada. Missões e MYRAs preservados." }, { headers: { "Cache-Control": "private, no-store" } });
}
export async function PATCH(request: Request, context: Context) { return changeJourney(request, context, false); }
export async function DELETE(request: Request, context: Context) { return changeJourney(request, context, true); }
