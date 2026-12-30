import { NextResponse } from "next/server";
import { aiLanguageRule, localeFromRequest } from "@/lib/i18n/locale";
import OpenAI from "openai";
import { noStore, requireUser } from "@/lib/supabase/route-auth";
import { crisisReply, moderationRisk, phraseRisk, type RiskKind } from "@/lib/companion/safety";
import { COMPANION_RULES, companionAllowed, sanitizeMemory, COMPANION_SHORTCUTS, shortcutFor } from "@/lib/companion/persona";

type Auth = Exclude<Awaited<ReturnType<typeof requireUser>>, { response: NextResponse }>;
const json = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: noStore });

async function gate() {
  const auth = await requireUser();
  if ("response" in auth) return { response: auth.response };
  if (!companionAllowed(auth.user.email)) return { response: json({ available: false }, 200) };
  return { auth };
}

/** Status, consent, memory and the last messages (own rows via RLS). */
export async function GET() {
  const g = await gate();
  if ("response" in g) return g.response;
  const { supabase, user } = g.auth as Auth;
  const [{ data: profile }, { data: msgs }] = await Promise.all([
    supabase.from("myryra_companion_profile").select("consented_at,adult_confirmed,memory,proactive").eq("owner_id", user.id).maybeSingle(),
    supabase.from("myryra_companion_messages").select("role,content,safety,created_at").eq("owner_id", user.id).order("created_at", { ascending: false }).limit(30),
  ]);
  return json({ available: true, consented: Boolean(profile?.consented_at && profile.adult_confirmed), memory: sanitizeMemory(profile?.memory), proactive: profile?.proactive ?? true, messages: (msgs ?? []).reverse() });
}

/** Consent (18+), memory edits, proactive toggle. */
export async function PUT(request: Request) {
  const g = await gate();
  if ("response" in g) return g.response;
  const { supabase, user } = g.auth as Auth;
  const body = await request.json().catch(() => null) as { consent?: boolean; adult?: boolean; memory?: unknown; proactive?: boolean } | null;
  if (!body) return json({ error: "Dados inválidos." }, 400);
  const patch: Record<string, unknown> = { owner_id: user.id, updated_at: new Date().toISOString() };
  if (body.consent === true) {
    if (body.adult !== true) return json({ error: "O modo Conversar é para maiores de 18 anos." }, 400);
    patch.consented_at = new Date().toISOString(); patch.adult_confirmed = true;
  }
  if (body.memory !== undefined) patch.memory = sanitizeMemory(body.memory);
  if (typeof body.proactive === "boolean") patch.proactive = body.proactive;
  const { error } = await supabase.from("myryra_companion_profile").upsert(patch, { onConflict: "owner_id" });
  return error ? json({ error: "Não foi possível salvar agora." }, 503) : json({ ok: true });
}

/** "Apagar tudo": conversations and memory, now. */
export async function DELETE() {
  const g = await gate();
  if ("response" in g) return g.response;
  const { supabase, user } = g.auth as Auth;
  const [a, b] = await Promise.all([
    supabase.from("myryra_companion_messages").delete().eq("owner_id", user.id),
    supabase.from("myryra_companion_profile").update({ memory: [], updated_at: new Date().toISOString() }).eq("owner_id", user.id),
  ]);
  return a.error || b.error ? json({ error: "Não foi possível apagar agora." }, 503) : json({ ok: true });
}

/** One message. Safety check first; crisis replies never count against the quota and never show limits. */
export async function POST(request: Request) {
  const langRule = aiLanguageRule(localeFromRequest(request));
  const g = await gate();
  if ("response" in g) return g.response;
  const { supabase, user } = g.auth as Auth;
  const body = await request.json().catch(() => null) as { message?: string } | null;
  const text = String(body?.message ?? "").replace(/[\u0000-\u0008\u000b-\u001f]/g, " ").trim().slice(0, 1500);
  if (!text) return json({ error: "Escreva uma mensagem." }, 400);
  const { data: profile } = await supabase.from("myryra_companion_profile").select("consented_at,adult_confirmed,memory").eq("owner_id", user.id).maybeSingle();
  if (!profile?.consented_at || !profile.adult_confirmed) return json({ error: "Aceite o combinado para começar.", code: "CONSENT_REQUIRED" }, 403);
  const ai = process.env.OPENAI_API_KEY ? new OpenAI({ apiKey: process.env.OPENAI_API_KEY, timeout: 15000, maxRetries: 0 }) : null;

  // 1) Safety: phrases + moderation model. Either one wins.
  let risk: RiskKind | null = phraseRisk(text);
  if (!risk && ai) {
    try { const m = await ai.moderations.create({ model: "omni-moderation-latest", input: text }); risk = moderationRisk(m.results[0]?.categories as unknown as Record<string, boolean>); } catch { /* phrase check still applies */ }
  }
  if (risk) {
    const reply = crisisReply(risk);
    await supabase.from("myryra_companion_messages").insert([{ owner_id: user.id, role: "user", content: text, safety: true }, { owner_id: user.id, role: "assistant", content: reply, safety: true }]);
    console.warn("[companion-safety]", JSON.stringify({ kind: risk })); // count only, never the text
    return json({ reply, safety: true });
  }

  // 2) Quota (same daily MIKA conversations as the rest of the app).
  try {
    const { checkConciergeRateLimit } = await import("@/lib/rate-limit");
    const limit = await checkConciergeRateLimit(user.id);
    if (!limit.allowed) return NextResponse.json({ error: "Suas conversas com a MIKA de hoje acabaram. Amanhã tem mais!", code: "LIMIT" }, { status: 429, headers: { ...noStore, "Retry-After": String(Math.max(1, Math.ceil((limit.reset - Date.now()) / 1000))) } });
  } catch { return json({ error: "Conversa indisponível agora. Tente em instantes." }, 503); }
  if (!ai) return json({ error: "Conversa indisponível agora." }, 503);

  // 3) Context: memory, active dreams, recent proofs, last messages.
  const since = new Date(Date.now() - 14 * 86_400_000).toISOString();
  const [{ data: history }, { data: journeys }] = await Promise.all([
    supabase.from("myryra_companion_messages").select("role,content").eq("owner_id", user.id).order("created_at", { ascending: false }).limit(12),
    supabase.from("myryra_journeys").select("id,title").eq("owner_id", user.id).eq("status", "active").limit(5),
  ]);
  const ids = (journeys ?? []).map(j => j.id);
  const { count: recent } = ids.length ? await supabase.from("myryra_journey_missions").select("id", { count: "exact", head: true }).in("journey_id", ids).eq("status", "completed").gte("completed_at", since) : { count: 0 };
  const memory = sanitizeMemory(profile.memory);
  const firstName = typeof user.user_metadata?.full_name === "string" ? user.user_metadata.full_name.trim().split(/\s+/)[0].slice(0, 30) : "";
  const context = [
    firstName ? `Nome: ${firstName}.` : "",
    journeys?.length ? `Sonhos ativos: ${journeys.map(j => j.title).join("; ")}.` : "Ainda sem sonho ativo na MYRYRA.",
    `Missões provadas nos últimos 14 dias: ${recent ?? 0}.`,
    memory.length ? `O que você lembra dela(e): ${memory.join(" | ")}.` : "",
  ].filter(Boolean).join("\n");

  try {
    const res = await ai.responses.create({
      model: "gpt-4.1-mini", store: false, max_output_tokens: 350,
      instructions: `${COMPANION_RULES}${langRule ? "\n\n" + langRule : ""}\n\nContexto da pessoa (não repita literalmente):\n${context}`,
      input: [...(history ?? []).reverse().filter(h => h.content).map(h => ({ role: h.role as "user" | "assistant", content: String(h.content).slice(0, 1500) })), { role: "user" as const, content: text }],
      text: { format: { type: "json_schema", name: "mika_companion", strict: true, schema: { type: "object", additionalProperties: false, required: ["reply", "remember", "open"], properties: { reply: { type: "string" }, remember: { anyOf: [{ type: "string" }, { type: "null" }] }, open: { anyOf: [{ type: "string", enum: Object.keys(COMPANION_SHORTCUTS) }, { type: "null" }] } } } } },
    });
    const out = JSON.parse(res.output_text) as { reply: string; remember: string | null; open: string | null };
    const reply = String(out.reply ?? "").trim().slice(0, 1500) || "Estou aqui com você. Me conta mais?";
    // The model's reply is checked too: never show a reply that itself trips the safety check.
    const replyRisk = phraseRisk(reply);
    const finalReply = replyRisk === "self_harm" ? crisisReply("self_harm") : reply;
    await supabase.from("myryra_companion_messages").insert([{ owner_id: user.id, role: "user", content: text }, { owner_id: user.id, role: "assistant", content: finalReply, safety: Boolean(replyRisk) }]);
    if (out.remember && !replyRisk) {
      const next = sanitizeMemory([...memory, out.remember]);
      if (next.length !== memory.length || next.at(-1) !== memory.at(-1)) await supabase.from("myryra_companion_profile").update({ memory: next, updated_at: new Date().toISOString() }).eq("owner_id", user.id);
    }
    return json({ reply: finalReply, open: replyRisk ? null : shortcutFor(out.open) });
  } catch {
    return json({ error: "Tive um probleminha agora. Tenta de novo?" }, 503);
  }
}
