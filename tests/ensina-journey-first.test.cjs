const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");

test("Ensina puts learning for your journey first; a loose topic is secondary", () => {
  const p = fs.readFileSync("src/app/mika-professora/page.tsx", "utf8");
  assert.ok(p.indexOf("Aprender para a sua jornada") < p.indexOf('id="lesson-topic"'));
  assert.match(p, /Ou outro assunto \(opcional\)/);
  assert.match(p, /setJourneyId\(cur => cur \|\| active\[0\]\.id\)/);
  assert.match(p, /get\("topic"\)\) \{/);   // a topic from the capture bar or the MIKA keeps a free lesson
});
