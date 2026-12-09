import { NextResponse } from "next/server";
import OpenAI from "openai";
import { noStore, readSmallJson, requireUser } from "@/lib/supabase/route-auth";
import { checkVoiceRateLimit } from "@/lib/rate-limit";
import { speakableText } from "@/lib/voice/speak";

export const maxDuration = 30;

const VOICE_INSTRUCTIONS = "Fale em português do Brasil, com sotaque brasileiro natural. Voz feminina, calorosa, acolhedora e próxima, ritmo calmo e claro, como uma amiga que apoia.";

/** MIKA's neural voice: text → MP3 (OpenAI TTS). The client falls back to the device voice on any error. */
export async function POST(request: Request) {
  const auth = await requireUser();
  if ("response" in auth) return auth.response;
  const body = await readSmallJson(request, 8000);
  if (body instanceof NextResponse) return body;
  const text = speakableText(typeof body.text === "string" ? body.text : "").slice(0, 1200);
  if (!text) return NextResponse.json({ error: "Nada para ler." }, { status: 400, headers: noStore });
  const key = process.env.OPENAI_API_KEY;
  if (!key) return NextResponse.json({ error: "Voz indisponível." }, { status: 503, headers: noStore });
  try {
    if (!(await checkVoiceRateLimit(auth.user.id)).allowed) return NextResponse.json({ error: "Limite de voz atingido por agora." }, { status: 429, headers: noStore });
  } catch { return NextResponse.json({ error: "Voz indisponível agora." }, { status: 503, headers: noStore }); }
  const client = new OpenAI({ apiKey: key, timeout: 25_000, maxRetries: 1 });
  try {
    let speech: Response;
    try {
      speech = await client.audio.speech.create({ model: process.env.MIKA_TTS_MODEL || "gpt-4o-mini-tts", voice: (process.env.MIKA_TTS_VOICE || "nova") as "nova", input: text, instructions: VOICE_INSTRUCTIONS, response_format: "mp3" });
    } catch {
      speech = await client.audio.speech.create({ model: "tts-1", voice: "nova", input: text, response_format: "mp3" });
    }
    const audio = await speech.arrayBuffer();
    return new NextResponse(audio, { headers: { "Content-Type": "audio/mpeg", "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" } });
  } catch {
    return NextResponse.json({ error: "Não foi possível gerar a voz agora." }, { status: 502, headers: noStore });
  }
}
