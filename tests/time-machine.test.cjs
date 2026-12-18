const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const ts = require("typescript");
const read = (f) => fs.readFileSync(f, "utf8");
const load = (f) => { const m = { exports: {} }; new Function("module", "exports", "require", ts.transpileModule(read(f), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText)(m, m.exports, require); return m.exports; };
const { costOfWaiting } = load("src/lib/journey/time-machine.ts");

test("30 min/dia todos os dias: ~182 h em 1 ano, ~91 h começando em 6 meses (exemplo do roteiro)", () => {
  const r = costOfWaiting({ daysPerWeek: 7, minutesPerSession: 30 });
  assert.equal(r.yearNow, 182);
  assert.equal(r.yearLater, 91);
  assert.equal(r.target, null);
});

test("ritmo semanal e mensal, minutos fora da faixa são limitados", () => {
  assert.equal(costOfWaiting({ daysPerWeek: 3, minutesPerSession: 20 }).yearNow, 52);
  assert.equal(costOfWaiting({ daysPerWeek: 3, monthly: true, minutesPerSession: 60 }).yearNow, 12);
  assert.equal(costOfWaiting({ daysPerWeek: 99, minutesPerSession: 60 }).yearNow, costOfWaiting({ daysPerWeek: 7, minutesPerSession: 60 }).yearNow);
  assert.ok(costOfWaiting({ daysPerWeek: 3, minutesPerSession: 0 }).yearNow > 0);
});

test("data-alvo: começar hoje rende mais que começar em 1 mês; data passada ou inválida é ignorada", () => {
  const today = new Date("2026-12-17T12:00:00Z");
  const r = costOfWaiting({ daysPerWeek: 5, minutesPerSession: 30, targetDate: "2027-06-17", today });
  assert.ok(r.target && r.target.now > r.target.later && r.target.days === 182);
  assert.equal(costOfWaiting({ daysPerWeek: 5, minutesPerSession: 30, targetDate: "2026-01-01", today }).target, null);
  assert.equal(costOfWaiting({ daysPerWeek: 5, minutesPerSession: 30, targetDate: "amanhã", today }).target, null);
  assert.equal(costOfWaiting({ daysPerWeek: 5, minutesPerSession: 30, targetDate: "2027-01-10", today }).target.later, 0);
});

test("Time Machine aparece na prévia do plano, antes do botão Começar hoje, sem IA", () => {
  const p = read("src/app/dashboard/mika-journey-planner.tsx");
  assert.ok(p.indexOf("<TimeMachineCard") > 0 && p.indexOf("<TimeMachineCard") < p.indexOf('tx("Começar hoje")'));
  assert.doesNotMatch(read("src/lib/journey/time-machine.ts") + read("src/app/dashboard/time-machine-card.tsx"), /fetch\(|openai/i);
});
