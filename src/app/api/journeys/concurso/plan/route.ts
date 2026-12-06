import { NextResponse } from "next/server";
import { hasCurrentLegalAcceptance } from "@/lib/privacy/legal-acceptance";
import { noStore, readSmallJson, requireUser } from "@/lib/supabase/route-auth";
import { checkDocumentPlanFeature } from "@/lib/billing/plan-limits";
import { validateEditalExtraction } from "@/lib/concurso/edital";
import { buildConcursoDraft } from "@/lib/concurso/study-plan";
import { storeJourneySnapshot } from "@/lib/journey/journey-snapshot-store";

// Modo Concurso — builds the study plan from the REVIEWED edital and stores an owner-bound,
// signed snapshot. The journey is created only by /api/journeys/confirm after explicit confirmation.
export async function POST(request: Request) {
  const body = await readSmallJson(request, 40_000);
  if (body instanceof NextResponse) return body;
  let edital;
  try { edital = validateEditalExtraction(body); } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Dados inválidos." }, { status: 400, headers: noStore });
  }
  if (!edital.examDate) return NextResponse.json({ error: "Informe a data da prova." }, { status: 400, headers: noStore });
  const auth = await requireUser();
  if ("response" in auth) return auth.response;
  try {
    const denial = await checkDocumentPlanFeature(auth.user.id);
    if (denial) return NextResponse.json({ error: denial.error, code: denial.code, upgradeUrl: denial.upgradeUrl }, { status: 403, headers: noStore });
  } catch { return NextResponse.json({ error: "Não foi possível verificar seu plano. Tente de novo." }, { status: 503, headers: noStore }); }
  if (process.env.MYRYRA_LEGAL_ACCEPTANCE_GATE_ENABLED === "true" && !(await hasCurrentLegalAcceptance(auth.user.id, auth.supabase)))
    return NextResponse.json({ error: "Aceite dos documentos legais vigentes necessário.", code: "LEGAL_ACCEPTANCE_REQUIRED" }, { status: 403, headers: noStore });
  let plan;
  try { plan = buildConcursoDraft({ contest: edital.contest, examDate: edital.examDate, subjects: edital.subjects }); }
  catch (error) { return NextResponse.json({ error: error instanceof Error ? error.message : "Plano inválido." }, { status: 400, headers: noStore }); }
  const { allocation, ...draft } = plan;
  try {
    const snapshotId = await storeJourneySnapshot(auth.supabase, draft);
    return NextResponse.json({ draft, allocation, snapshotId, expiresInSeconds: 900 }, { headers: noStore });
  } catch (cause) {
    console.error("[concurso-plan] snapshot_failed", { category: cause instanceof Error ? cause.name : "unknown" });
    return NextResponse.json({ error: "Não foi possível preparar a prévia. Tente de novo." }, { status: 503, headers: noStore });
  }
}
