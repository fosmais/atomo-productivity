const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const read = p => fs.readFileSync(p, "utf8");

test("new users see the planner open with goal chips on the Journey", () => {
  const page = read("src/app/journey/page.tsx");
  assert.match(page, /!returning && \(\s*<section id="journey-create"/);
  assert.match(page, /<GoalChips \/>/);
  assert.match(page, /returning && <section id="journey-create-details"/);
  assert.match(page, /<PlanetTabs label="Seções do Planeja"/);
  assert.match(read("src/app/journey/goal-chips.tsx"), /myryra:prefill-goal/);
  assert.match(read("src/app/dashboard/mika-journey-planner.tsx"), /addEventListener\("myryra:prefill-goal"/);
});

test("first journey ends with a first-mission call to action", () => {
  assert.match(read("src/app/dashboard/mika-journey-planner.tsx"), /Começar minha 1ª missão/);
  assert.match(read("src/lib/journey/generate-suggested-journey.ts"), /já é parte real do objetivo e cabe em 10 a 15 minutos/);
});

test("no English tagline left in user-facing screens", () => {
  for (const f of ["src/app/layout.tsx", "src/app/page.tsx", "src/app/dashboard/vyra-header.tsx", "src/app/c/[token]/page.tsx"])
    assert.doesNotMatch(read(f), /Your life\. In sync\./, f);
});
