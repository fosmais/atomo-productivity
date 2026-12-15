const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const read = p => fs.readFileSync(path.join(__dirname, "..", p), "utf8");
const { createJourneyDraft } = require("../src/lib/journey/create-journey-draft.ts");
const today = new Date("2026-12-09T12:00:00Z");

test("1x por mês: um bloco por mês, com a parcela do cofrinho em sonho de dinheiro", () => {
  const d = createJourneyDraft({ title: "Viajar para fora", targetDate: "2027-10-08", weeklyAvailabilityDays: 1, cadence: "monthly" }, today);
  const months = new Set(d.missions.map(m => m.week));
  assert.equal(months.size, Math.ceil(d.weeks / 4));
  assert.ok([...months].every(w => (w - 1) % 4 === 0), "missões só nas semanas 1, 5, 9...");
  assert.ok(d.missions.some(m => /Guardar a parcela do mês/.test(m.title)));
  assert.ok(d.missions.every(m => /^Mês \d+: /.test(m.title)));
});

test("1x por mês sem data-alvo: 6 meses; sonho sem dinheiro não tem parcela", () => {
  const d = createJourneyDraft({ title: "Aprender violão", cadence: "monthly" }, today);
  assert.equal(d.weeks, 24);
  assert.equal(new Set(d.missions.map(m => m.week)).size, 6);
  assert.ok(!d.missions.some(m => /parcela/.test(m.title)));
});

test("ritmo semanal continua igual e é determinístico para a confirmação", () => {
  const a = createJourneyDraft({ title: "Viajar para fora", targetDate: "2027-10-08", weeklyAvailabilityDays: 1, cadence: "monthly" }, today);
  const b = createJourneyDraft({ title: "Viajar para fora", targetDate: "2027-10-08", weeklyAvailabilityDays: 1, cadence: "monthly" }, today);
  assert.deepEqual(a, b);
  const w = createJourneyDraft({ title: "Aprender violão", weeklyAvailabilityDays: 3 }, today);
  assert.ok(w.missions.every(m => /^Semana \d+: /.test(m.title)));
});

test("APIs aceitam só weekly/monthly e o planejador envia o ritmo na confirmação", () => {
  for (const f of ["draft", "ai-preview", "confirm"]) assert.match(read(`src/app/api/journeys/${f}/route.ts`), /cadence !== "weekly" && \w+\.cadence !== "monthly"/);
  const planner = read("src/app/dashboard/mika-journey-planner.tsx");
  assert.match(planner, /label: "1x por mês \(guardar dinheiro\)", days: 1, monthly: true/);
  assert.match(planner, /weeklyAvailabilityDays: days, \.\.\.\(monthly \? \{ cadence: "monthly" \} : \{\}\),/);
});
