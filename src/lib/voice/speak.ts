// MIKA's voice in the browser (speechSynthesis): pt-BR, a female voice when the
// device has one, emojis and links stripped so they are not read aloud.

/** Text as it should be read aloud: no emojis, no URLs, no markdown symbols. */
export function speakableText(text: string): string {
  return text
    .replace(/https?:\/\/\S+/g, "")
    .replace(/[\p{Extended_Pictographic}\u{FE0F}\u{200D}]/gu, "")
    .replace(/[*_#`>|]/g, "")
    .replace(/\s+\n/g, "\n")
    .replace(/[ \t]{2,}/g, " ")
    .trim();
}

const FEMALE = /luciana|francisca|vitoria|vitória|maria|fernanda|camila|thalita|leila|female|feminina|google português do brasil/i;

export function pickVoice(voices: SpeechSynthesisVoice[]): SpeechSynthesisVoice | null {
  const pt = voices.filter(v => /^pt(-|_)?BR/i.test(v.lang));
  return pt.find(v => FEMALE.test(v.name)) ?? pt[0] ?? voices.find(v => /^pt/i.test(v.lang)) ?? null;
}

export function canSpeak() {
  return typeof window !== "undefined" && "speechSynthesis" in window && typeof SpeechSynthesisUtterance !== "undefined";
}

/** Speak `text`; resolves when finished or cancelled. */
export function speak(text: string, onEnd?: () => void) {
  if (!canSpeak()) { onEnd?.(); return; }
  const synth = window.speechSynthesis;
  synth.cancel();
  const u = new SpeechSynthesisUtterance(speakableText(text));
  u.lang = "pt-BR"; u.rate = 1; u.pitch = 1.05;
  const voice = pickVoice(synth.getVoices());
  if (voice) u.voice = voice;
  u.onend = () => onEnd?.(); u.onerror = () => onEnd?.();
  synth.speak(u);
}

export function stopSpeaking() { if (canSpeak()) window.speechSynthesis.cancel(); }

/** Base MIME the transcription API accepts ("audio/webm;codecs=opus" → "audio/webm"). */
export function baseAudioType(type: string): { type: string; ext: string } {
  const base = type.split(";")[0].trim().toLowerCase();
  if (base === "audio/mp4" || base === "audio/x-m4a" || base === "audio/m4a") return { type: "audio/mp4", ext: "m4a" };
  if (base === "audio/mpeg" || base === "audio/mp3") return { type: "audio/mpeg", ext: "mp3" };
  if (base === "audio/wav") return { type: "audio/wav", ext: "wav" };
  return { type: "audio/webm", ext: "webm" };
}
