import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { hasCurrentLegalAcceptance } from "@/lib/privacy/legal-acceptance";
import { getServerAvailability } from "@/lib/server-availability";
import { bookingErrorCode, proposeJourneyAgenda } from "@/lib/journey/agenda-proposal";

// "Meta → Agenda em 1 toque"
// GET  proposes one free slot per pending, not-yet-scheduled mission (no writes).
// POST books only the items the user approved, one by one, through the
//      myryra_book_journey_lesson RPC (ownership, duplicate and conflict checks
//      in the database). Partial results are reported; nothing is retried.

type Context = { params: Promise<{ journeyId: string }> };
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const isoInstant = /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d+)?(?:Z|[+-]\d\d:\d\d)$/;
const noStore = { "Cache-Control": "private, no-store" };
const HORIZON_DAYS = 14;

async function authorize(journeyId: string) {
  const supabase = await createClient();
  const { data: { user }, error } = await supabase.auth.getUser();
  if (error || !user) return { response: NextResponse.json({ error: "Autenticação necessária.", code: "COOKIE_SESSION_REQUIRED" }, { status: 401, headers: noStore }) };
  const assurance = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
  if (assurance.error) return { response: NextResponse.json({ error: "Verificação indisponível." }, { status: 503, headers: noStore }) };
  if (assurance.data.nextLevel === "aal2" && assurance.data.currentLevel !== "aal2")
    return { response: NextResponse.json({ error: "Verificação adicional necessária.", code: "MFA_REQUIRED" }, { status: 403, headers: noStore }) };
  const { data: journey, error: journeyError } = await supabase.from("myryra_journeys")
    .select("id,status,target_date").eq("id", journeyId).eq("owner_id", user.id).maybeSingle();
  if (journeyError) return { response: NextResponse.json({ error: "Falha ao verificar jornada." }, { status: 500, headers: noStore }) };
  if (!journey) return { response: NextResponse.json({ error: "Jornada não encontrada." }, { status: 404, headers: noStore }) };
  if (journey.status !== "active") return { response: NextResponse.json({ error: "Retome a jornada para planejar a agenda." }, { status: 409, headers: noStore }) };
  return { supabase, user, journey };
}

async function scheduledMissionIds(supabase: Awaited<ReturnType<typeof createClient>>, userId: string, journeyId: string) {
  const prefix = `Jornada ${journeyId} · missão `;
  const { data, error } = await supabase.from("events").select("notes")
    .eq("user_id", userId).is("deleted_at", null).like("notes", `${prefix}%`).limit(200);
  if (error) throw new Error("Falha ao consultar a agenda.");
  const ids = new Set<string>();
  for (const row of data ?? []) {
    const match = typeof row.notes === "string" ? row.notes.slice(prefix.length).match(/^([0-9a-f-]{36})\./i) : null;
    if (match) ids.add(match[1].toLowerCase());
  }
  return ids;
}

export async function GET(_request: Request, context: Context) {
  const { journeyId } = await context.params;
  if (!uuid.test(journeyId)) return NextResponse.json({ error: "Identificador inválido." }, { status: 400, headers: noStore });
  const auth = await authorize(journeyId);
  if ("response" in auth) return auth.response;
  const { supabase, user, journey } = auth;

  const { data: missions, error: missionsError } = await supabase.from("myryra_journey_missions")
    .select("id,title,status,created_at").eq("journey_id", journeyId).eq("status", "pending")
    .order("created_at", { ascending: true }).order("id", { ascending: true }).limit(60);
  if (missionsError) return NextResponse.json({ error: "Falha ao consultar missões." }, { status: 500, headers: noStore });

  let alreadyScheduled: Set<string>;
  try { alreadyScheduled = await scheduledMissionIds(supabase, user.id, journeyId); }
  catch { return NextResponse.json({ error: "Falha ao consultar a agenda." }, { status: 503, headers: noStore }); }

  const pending = (missions ?? []).filter(m => !alreadyScheduled.has(String(m.id).toLowerCase()));
  if (pending.length === 0)
    return NextResponse.json({ items: [], unscheduled: [], alreadyScheduled: alreadyScheduled.size, horizonDays: HORIZON_DAYS }, { headers: noStore });

  let availability: Awaited<ReturnType<typeof getServerAvailability>>;
  try { availability = await getServerAvailability(supabase, user.id, new Date(), HORIZON_DAYS); }
  catch { return NextResponse.json({ error: "Não foi possível calcular seus horários livres." }, { status: 503, headers: noStore }); }

  const proposal = proposeJourneyAgenda(
    pending.map(m => ({ id: m.id, title: m.title })),
    availability.days.flatMap(d => d.available),
    { now: new Date(), timeZone: availability.preferences.timeZone, targetDate: journey.target_date, maxItems: 10 },
  );
  return NextResponse.json({
    ...proposal,
    alreadyScheduled: alreadyScheduled.size,
    horizonDays: HORIZON_DAYS,
    timeZone: availability.preferences.timeZone,
  }, { headers: noStore });
}

export async function POST(request: Request, context: Context) {
  const { journeyId } = await context.params;
  if (!uuid.test(journeyId)) return NextResponse.json({ error: "Identificador inválido." }, { status: 400, headers: noStore });
  if (!(request.headers.get("content-type") ?? "").toLowerCase().startsWith("application/json"))
    return NextResponse.json({ error: "Envie JSON." }, { status: 415, headers: noStore });
  let body: unknown;
  try {
    const raw = await request.text();
    if (raw.length > 4096) return NextResponse.json({ error: "Solicitação muito grande." }, { status: 413, headers: noStore });
    body = JSON.parse(raw);
  } catch { return NextResponse.json({ error: "JSON inválido." }, { status: 400, headers: noStore }); }
  const items = body && typeof body === "object" && !Array.isArray(body) ? (body as { items?: unknown }).items : undefined;
  if (!Array.isArray(items) || items.length === 0 || items.length > 10)
    return NextResponse.json({ error: "Envie de 1 a 10 horários aprovados." }, { status: 400, headers: noStore });
  const approved: { missionId: string; startsAt: string }[] = [];
  const seen = new Set<string>();
  for (const item of items) {
    const missionId = item && typeof item === "object" ? (item as { missionId?: unknown }).missionId : undefined;
    const startsAt = item && typeof item === "object" ? (item as { startsAt?: unknown }).startsAt : undefined;
    if (typeof missionId !== "string" || !uuid.test(missionId) || typeof startsAt !== "string" ||
        !isoInstant.test(startsAt) || !Number.isFinite(Date.parse(startsAt)) || seen.has(missionId.toLowerCase()))
      return NextResponse.json({ error: "Horário aprovado inválido." }, { status: 400, headers: noStore });
    seen.add(missionId.toLowerCase());
    approved.push({ missionId, startsAt });
  }

  const auth = await authorize(journeyId);
  if ("response" in auth) return auth.response;
  const { supabase, user } = auth;
  if (process.env.MYRYRA_LEGAL_ACCEPTANCE_GATE_ENABLED === "true" && !(await hasCurrentLegalAcceptance(user.id, supabase)))
    return NextResponse.json({ error: "Aceite dos documentos legais vigentes necessário.", code: "LEGAL_ACCEPTANCE_REQUIRED" }, { status: 403, headers: noStore });

  const results: { missionId: string; startsAt: string; status: "scheduled" | ReturnType<typeof bookingErrorCode>; eventId?: string }[] = [];
  for (const item of approved) {
    const { data, error } = await supabase.rpc("myryra_book_journey_lesson", {
      p_journey_id: journeyId,
      p_mission_id: item.missionId,
      p_starts_at: item.startsAt,
    });
    if (error) results.push({ ...item, status: bookingErrorCode(error.code) });
    else results.push({ ...item, status: "scheduled", eventId: typeof data === "string" ? data : undefined });
  }
  const scheduled = results.filter(r => r.status === "scheduled").length;
  return NextResponse.json({ results, scheduled, failed: results.length - scheduled }, { status: scheduled > 0 ? 200 : 409, headers: noStore });
}
