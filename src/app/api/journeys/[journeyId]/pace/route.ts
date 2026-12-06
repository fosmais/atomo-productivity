import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { analyzeJourneyPace } from "@/lib/journey/realistic-plan";

// Plano Realista (E5): read-only pace analysis of a journey owned by the caller.
// Changing the deadline stays with PATCH /api/journeys/[id] after explicit consent.

type Context = { params: Promise<{ journeyId: string }> };
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const noStore = { "Cache-Control": "private, no-store" };

export async function GET(_request: Request, context: Context) {
  const { journeyId } = await context.params;
  if (!uuid.test(journeyId)) return NextResponse.json({ error: "Identificador inválido." }, { status: 400, headers: noStore });
  const supabase = await createClient();
  const { data: { user }, error } = await supabase.auth.getUser();
  if (error || !user) return NextResponse.json({ error: "Autenticação necessária.", code: "COOKIE_SESSION_REQUIRED" }, { status: 401, headers: noStore });
  const assurance = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
  if (assurance.error) return NextResponse.json({ error: "Verificação indisponível." }, { status: 503, headers: noStore });
  if (assurance.data.nextLevel === "aal2" && assurance.data.currentLevel !== "aal2")
    return NextResponse.json({ error: "Verificação adicional necessária.", code: "MFA_REQUIRED" }, { status: 403, headers: noStore });

  const { data: journey, error: journeyError } = await supabase.from("myryra_journeys")
    .select("id,title,status,target_date,created_at").eq("id", journeyId).eq("owner_id", user.id).maybeSingle();
  if (journeyError) return NextResponse.json({ error: "Falha ao verificar jornada." }, { status: 500, headers: noStore });
  if (!journey) return NextResponse.json({ error: "Jornada não encontrada." }, { status: 404, headers: noStore });

  const [{ data: missions, error: missionsError }, { data: prefs }] = await Promise.all([
    supabase.from("myryra_journey_missions").select("status,completed_at").eq("journey_id", journeyId).limit(200),
    supabase.from("planning_preferences").select("time_zone").eq("user_id", user.id).maybeSingle(),
  ]);
  if (missionsError) return NextResponse.json({ error: "Falha ao consultar missões." }, { status: 500, headers: noStore });

  const analysis = analyzeJourneyPace(missions ?? [], {
    now: new Date(),
    journeyCreatedAt: journey.created_at,
    targetDate: journey.target_date ? String(journey.target_date).slice(0, 10) : null,
    timeZone: typeof prefs?.time_zone === "string" && prefs.time_zone ? prefs.time_zone : "America/Sao_Paulo",
  });
  return NextResponse.json({ journey: { id: journey.id, title: journey.title, targetDate: journey.target_date }, analysis }, { headers: noStore });
}
