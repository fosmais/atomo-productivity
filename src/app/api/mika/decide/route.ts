import { NextResponse } from "next/server";
import { aiLanguageRule, localeFromRequest } from "@/lib/i18n/locale";
import OpenAI from "openai";
import { noStore, readSmallJson, requireUser } from "@/lib/supabase/route-auth";
import { checkConciergeRateLimit } from "@/lib/rate-limit";
import { crisisReply, phraseRisk } from "@/lib/companion/safety";
import { DECISION_INSTRUCTIONS, DECISION_SCHEMA, sanitizeDecision } from "@/lib/decide/decision";

export const maxDuration = 45;

/** "Decidir com a MIKA": prós, contras, perguntas e um próximo passo. Safety first, then quota, then AI. */
export async function POST(request: Request) {
  const auth = await requireUser();
  if ("response" in auth) return auth.response;
  const body = await readSmallJson(request, 6000);
  if (body instanceof NextResponse) return body;
  const question = typeof body.question === "string" ? body.question.trim().slice(0, 600) : "";
  const options = (Array.isArray(body.options) ? body.options : []).filter((o): o is string => typeof o === "string").map(o => o.trim().slice(0, 80)).filter(Boolean).slice(0, 4);
  if (question.length < 8) return NextResponse.json({ error: "Conte um pouco mais sobre a decisão." }, { status: 400, headers: noStore });

  // A decision can hide a crisis ("não sei se continuo vivendo"): human help comes before any analysis.
  const risk = phraseRisk([question, ...options].join(" "));
  if (risk) return NextResponse.json({ safety: true, reply: crisisReply(risk) }, { headers: noStore });

  const limit = await checkConciergeRateLimit(auth.user.id);
  if (!limit.allowed) return NextResponse.json({ error: limit.reason === "minute" ? "Muitos pedidos em pouco tempo. Aguarde um minuto." : `Você usou as ${limit.dailyLimit} interações de hoje com a MIKA.`, code: limit.reason === "minute" ? "MINUTE_RATE_LIMIT" : "DAILY_PLAN_LIMIT" }, { status: 429, headers: noStore });
  if (!process.env.OPENAI_API_KEY) return NextResponse.json({ error: "A MIKA está indisponível agora." }, { status: 503, headers: noStore });

  try {
    const client = new OpenAI({ apiKey: process.env.OPENAI_API_KEY, timeout: 35000, maxRetries: 0 });
    const response = await client.responses.create({
      model: process.env.MYRYRA_MIKA_DECIDE_MODEL || "gpt-4.1-mini", store: false,
      text: { format: { type: "json_schema", name: "mika_decision", strict: true, schema: DECISION_SCHEMA as unknown as Record<string, unknown> } },
      instructions: [DECISION_INSTRUCTIONS, aiLanguageRule(localeFromRequest(request))].filter(Boolean).join("\n\n"),
      input: JSON.stringify({ decision: question, options }),
      max_output_tokens: 1400,
    });
    let raw: unknown;
    try { raw = JSON.parse(response.output_text ?? ""); } catch { raw = null; }
    const decision = sanitizeDecision(raw);
    if (!decision) return NextResponse.json({ error: "Não consegui organizar essa decisão. Tente contar de outro jeito." }, { status: 503, headers: noStore });
    return NextResponse.json({ decision }, { headers: noStore });
  } catch {
    return NextResponse.json({ error: "A MIKA está indisponível agora. Tente em instantes." }, { status: 503, headers: noStore });
  }
}
