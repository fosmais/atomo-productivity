const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const read = p => fs.readFileSync(path.join(__dirname, "..", p), "utf8");
const { speakableText, pickVoice, baseAudioType } = require("../src/lib/voice/speak.ts");

test("MIKA voice: reads text without emojis or links, prefers a pt-BR female voice", () => {
  assert.equal(speakableText("Que bom! 💜🎉 Veja em https://cvv.org.br agora"), "Que bom! Veja em agora");
  const v = (name, lang) => ({ name, lang });
  assert.equal(pickVoice([v("Google US English", "en-US"), v("Daniel", "pt-BR"), v("Luciana", "pt-BR")]).name, "Luciana");
  assert.equal(pickVoice([v("Google US English", "en-US"), v("Daniel", "pt-BR")]).name, "Daniel");
  assert.equal(pickVoice([v("Google US English", "en-US")]), null);
});

test("recorded audio is sent with a MIME type the transcription API accepts", () => {
  assert.deepEqual(baseAudioType("audio/webm;codecs=opus"), { type: "audio/webm", ext: "webm" });
  assert.deepEqual(baseAudioType("audio/mp4"), { type: "audio/mp4", ext: "m4a" });
  assert.deepEqual(baseAudioType(""), { type: "audio/webm", ext: "webm" });
  const api = read("src/app/api/myka/transcribe/route.ts");
  for (const t of ["audio/webm", "audio/mp4", "audio/mpeg", "audio/wav"]) assert.ok(api.includes(`"${t}"`), t);
});

test("companion chat: mic sends a voice message, replies to voice are spoken, crisis help stays", () => {
  const chat = read("src/components/companion-chat.tsx");
  assert.match(chat, /fetch\("\/api\/myka\/transcribe"/);
  assert.match(chat, /sendText\(out\.text\.trim\(\)\.slice\(0, 1500\), true\)/);
  assert.match(chat, /if \(viaVoice\) \{ setSpeaking\(index\); void speakNeural\(out\.reply/);
  assert.match(chat, /60_000/); // recordings are capped at one minute
  assert.match(chat, /tel:188/);
  assert.match(read("src/components/companion-entry.tsx"), /Só conversar com a MIKA/);
});

test("voz neural: servidor gera MP3 com limite próprio e o app volta para a voz do aparelho se falhar", () => {
  const route = read("src/app/api/mika/voice/route.ts");
  assert.match(route, /requireUser\(\)/);
  assert.match(route, /checkVoiceRateLimit\(auth\.user\.id\)/);
  assert.match(route, /speakableText\(.*\)\.slice\(0, 1200\)/);
  assert.match(route, /português do Brasil/);
  const speak = read("src/lib/voice/speak.ts");
  assert.match(speak, /fetch\("\/api\/mika\/voice"/);
  assert.match(speak, /\} catch \{\n\s+speak\(text, onEnd\);/);
  assert.match(read("src/lib/rate-limit.ts"), /prefix: "myryra:voice:daily:v1"/);
  assert.match(read("src/app/hoje/good-morning.tsx"), /speakNeural\(text, then\)/);
});
