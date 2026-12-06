const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const read = p => fs.readFileSync(p, "utf8");

test("today summary is read-only, owner-scoped and São Paulo based", () => {
  const api = read("src/app/api/mika/today/route.ts");
  assert.match(api, /requireUser/);
  assert.doesNotMatch(api, /\.insert\(|\.update\(|\.delete\(|\.rpc\(/);
  assert.match(api, /-03:00/);
  assert.match(api, /reviewsError \? 0/);
});

test("journey home shows the briefing for returning users without duplicating the next-step card", () => {
  assert.match(read("src/app/journey/page.tsx"), /\{returning && <TodayBriefing firstName=\{firstName\} \/>\}/);
  assert.doesNotMatch(read("src/app/journey/journey-trail.tsx"), /🎯 Seu próximo passo/);
  assert.match(read("src/app/journey/today-briefing.tsx"), /Seu dia com a MIKA/);
});
