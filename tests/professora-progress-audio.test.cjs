const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const read = p => fs.readFileSync(p, "utf8");

test("Ensina shows mastery per subject and listen/repeat practice", () => {
  const mastery = read("src/lib/learning/mastery.ts");
  assert.ok(mastery.includes("export function computeSubjects"));
  assert.ok(mastery.includes("REVIEW_POINTS"));
  const route = read("src/app/api/mika/lessons/progress/route.ts");
  assert.ok(route.includes("requireUser"));
  assert.ok(route.includes('.eq("owner_id", auth.user.id)'));
  const speech = read("src/lib/learning/speech.ts");
  for (const fn of ["detectLanguage", "extractPhrases", "similarity"]) assert.ok(speech.includes(`export function ${fn}`));
  const comp = read("src/components/speak-practice.tsx");
  assert.ok(comp.includes("speechSynthesis"));
  assert.ok(comp.includes("webkitSpeechRecognition"));
  const page = read("src/app/mika-professora/page.tsx");
  assert.ok(page.includes("/api/mika/lessons/progress"));
  assert.ok(page.includes("<SpeakPractice"));
  assert.ok(page.includes("Seu progresso"));
});
