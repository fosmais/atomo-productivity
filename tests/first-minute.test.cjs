const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const read = p => fs.readFileSync(path.join(__dirname, "..", p), "utf8");

test("primeiro minuto: quem ainda não tem jornada escolhe um sonho na Você", () => {
  const home = read("src/app/hoje/home-shelves.tsx");
  assert.match(home, /\{!hasJourneys && !dreamLater && \(\n\s+<section aria-labelledby="first-minute"/);
  assert.match(home, /href=\{`\/journey\?dream=\$\{d\.slug\}`\}/);
  assert.match(home, /\{hasJourneys && steps && !steps\.dismissed/);
});

test("primeiro minuto: sonho de dinheiro oferece o cofrinho logo após criar a jornada", () => {
  const planner = read("src/app/dashboard/mika-journey-planner.tsx");
  assert.match(planner, /\{moneyDream && <QuickPiggy title=\{moneyDream\.label\}/);
  const piggy = read("src/components/quick-piggy.tsx");
  assert.match(piggy, /from\("myryra_finance_goals"\)\.insert\(\{ user_id: auth\.user\.id/);
  assert.match(piggy, /nada é cobrado/);
});
