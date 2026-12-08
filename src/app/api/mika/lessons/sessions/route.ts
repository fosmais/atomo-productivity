import { authenticateMobile } from "@/lib/supabase/mobile-auth";
import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { hasCurrentLegalAcceptance } from "@/lib/privacy/legal-acceptance";

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

async function authenticatedClient(request: Request) {
  if (request.headers.has("authorization")) {
    const mobile = await authenticateMobile(request);

    if (!mobile.ok) return { error: mobile.response };

    return {
      supabase: mobile.supabase,
      user: mobile.user,
      token: mobile.token
    };
  }
  const supabase = await createClient();
  const { data: { user }, error } = await supabase.auth.getUser();
  if (error || !user) return { error: NextResponse.json({ error: "Autenticação necessária.", code: "COOKIE_SESSION_REQUIRED" }, { status: 401, headers: { "Cache-Control": "private, no-store" } }) };
  const assurance = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
  if (assurance.error) return { error: NextResponse.json({ error: "Verificação indisponível." }, { status: 503 }) };
  if (assurance.data.nextLevel === "aal2" && assurance.data.currentLevel !== "aal2")
    return { error: NextResponse.json({ error: "Verificação adicional necessária." }, { status: 403 }) };
  return { supabase, user, token: undefined };
}

export async function GET(request: Request) {
  const auth = await authenticatedClient(request);
  if (auth.error) return auth.error;
  const { supabase, user } = auth;
  const url = new URL(request.url);
  const journeyId = url.searchParams.get("journeyId");
  if (journeyId !== null && !uuid.test(journeyId))
    return NextResponse.json({ error: "Jornada inválida." }, { status: 400 });
  if (journeyId !== null) {
  const { data: journey, error: journeyError } = await supabase.from("myryra_journeys")
    .select("id").eq("id", journeyId).eq("owner_id", user.id).maybeSingle();
  if (journeyError) return NextResponse.json({ error: "Falha ao consultar jornada." }, { status: 500 });
  if (!journey) return NextResponse.json({ error: "Jornada não encontrada." }, { status: 404 });
  }
  const query = supabase.from("mika_teacher_sessions")
    .select("id,journey_id,mission_id,topic,level,status,scheduled_at,duration_minutes,created_at,updated_at")
    .eq("owner_id", user.id);
  const { data, error } = await (journeyId === null ? query.is("journey_id", null) : query.eq("journey_id", journeyId))
    .order("created_at", { ascending: false }).limit(30);
  if (error) return NextResponse.json({ error: "Histórico indisponível. Verifique se a migração foi aplicada." }, { status: 503 });
  return NextResponse.json({ sessions: data ?? [] }, { headers: { "Cache-Control": "private, no-store" } });
}

export async function POST(request: Request) {
  const auth = await authenticatedClient(request);
  if (auth.error) return auth.error;
  const { supabase, user } = auth;
  if (process.env.MYRYRA_LEGAL_ACCEPTANCE_GATE_ENABLED === "true" &&
      !(await hasCurrentLegalAcceptance(user.id, supabase, auth.token))) {
    return NextResponse.json(
      { error: "Aceite dos documentos legais vigentes necessário.", code: "LEGAL_ACCEPTANCE_REQUIRED" },
      { status: 403, headers: { "Cache-Control": "private, no-store" } },
    );
  }
  if (!(request.headers.get("content-type") ?? "").toLowerCase().startsWith("application/json"))
    return NextResponse.json({ error: "Envie JSON." }, { status: 415 });
  let body: Record<string, unknown>;
  try {
    const raw = await request.text();
    if (raw.length > 1024) return NextResponse.json({ error: "Solicitação muito grande." }, { status: 413 });
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw Error("invalid");
    body = parsed as Record<string, unknown>;
  } catch { return NextResponse.json({ error: "JSON inválido." }, { status: 400 }); }
  if ((body.journeyId !== undefined && body.journeyId !== null &&
      (typeof body.journeyId !== "string" || !uuid.test(body.journeyId))) ||
      (body.missionId !== undefined && !body.journeyId) ||
      (body.durationMinutes !== undefined && (typeof body.durationMinutes !== "number" || ![15,20,30,45,60].includes(body.durationMinutes))) ||
      typeof body.topic !== "string" || !body.topic.trim() || body.topic.length > 120 ||
      (body.missionId !== undefined && (typeof body.missionId !== "string" || !uuid.test(body.missionId))) ||
      (body.scheduledAt !== undefined && (typeof body.scheduledAt !== "string" || !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d+)?(?:Z|[+-]\d\d:\d\d)$/.test(body.scheduledAt) || !Number.isFinite(Date.parse(body.scheduledAt)) || Date.parse(body.scheduledAt) < Date.now() + 60000 || Date.parse(body.scheduledAt) > Date.now() + 366 * 86400000)) ||
      (body.level !== undefined && (typeof body.level !== "string" || !body.level.trim() || body.level.length > 40)))
    return NextResponse.json({ error: "Dados da aula inválidos." }, { status: 400 });

  let journey: {id:string;status:string}|null = null;

  if (typeof body.journeyId === "string") {
    const {data,error:journeyError} = await supabase
      .from("myryra_journeys")
      .select("id,status")
      .eq("id",body.journeyId)
      .eq("owner_id",user.id)
      .maybeSingle();

    if (journeyError) {
      return NextResponse.json(
        {error:"Falha ao consultar jornada."},
        {status:500}
      );
    }

    if (!data) {
      return NextResponse.json(
        {error:"Jornada nao encontrada."},
        {status:404}
      );
    }

    if (data.status !== "active") {
      return NextResponse.json(
        {error:"Retome a jornada antes de criar aulas."},
        {status:409}
      );
    }

    journey = data;
  }

  // Verify an optional mission link before writing; the database trigger independently enforces it.
  if (typeof body.missionId === "string") {
    if (!journey) {
      return NextResponse.json(
        {error:"Missao exige uma jornada."},
        {status:400}
      );
    }
    const { data: mission, error: missionError } = await supabase.from("myryra_journey_missions")
      .select("id").eq("id", body.missionId).eq("journey_id", journey.id).maybeSingle();
    if (missionError) return NextResponse.json({ error: "Não foi possível verificar a missão." }, { status: 503 });
    if (!mission) return NextResponse.json({ error: "Missão não pertence a esta jornada." }, { status: 404 });
  }
  const { data, error } = await supabase.from("mika_teacher_sessions")
    .insert({ owner_id: user.id, journey_id: journey?.id ?? null, ...(typeof body.missionId === "string" ? { mission_id: body.missionId } : {}), topic: body.topic.trim(), duration_minutes: typeof body.durationMinutes === "number" ? body.durationMinutes : 30, level: typeof body.level === "string" ? body.level.trim() : "iniciante", scheduled_at: typeof body.scheduledAt === "string" ? body.scheduledAt : null })
    .select("id,journey_id,mission_id,topic,level,status,scheduled_at,duration_minutes,created_at").single();
  if (error) return NextResponse.json({ error: "Não foi possível criar sessão. Verifique se a migração foi aplicada." }, { status: 503 });
  // Spaced repetition (1, 3 and 7 days). Best effort: the lesson itself never fails because of it.
  // A lesson scheduled for later (e.g. a "trilha de aulas") gets its reviews when it is actually
  // studied (first chat message), so no review comes before the lesson.
  const future = typeof data.scheduled_at === "string" && Date.parse(data.scheduled_at) > Date.now() + 3_600_000;
  const { error: reviewError } = future ? { error: null } : await supabase.rpc("myryra_schedule_lesson_reviews", { p_session_id: data.id });
  if (reviewError) console.error("[lesson-reviews] schedule failed", { code: reviewError.code });
  return NextResponse.json({ session: data, reviewsScheduled: !future && !reviewError }, { status: 201, headers: { "Cache-Control": "private, no-store" } });
}
