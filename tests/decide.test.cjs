const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const read = p => fs.readFileSync(path.join(__dirname, "..", p), "utf8");
const { sanitizeDecision, DECISION_INSTRUCTIONS } = require("../src/lib/decide/decision.ts");

test("decidir: saída da IA é limitada e validada", () => {
  const ok = sanitizeDecision({ summary: "Mudar de cidade pelo emprego.", options: [{ name: "Aceitar", pros: ["salário", "a", "b", "c", "d"], cons: ["longe da família"] }, { name: "Ficar", pros: ["perto"], cons: [] }, { name: "", pros: [], cons: [] }], questions: ["O que pesa mais?"], next_step: "Listar custos da mudança", caution: "" });
  assert.equal(ok.options.length, 2);
  assert.equal(ok.options[0].pros.length, 4);
  assert.equal(sanitizeDecision({ summary: "x", options: [{ name: "só uma", pros: [], cons: [] }], questions: [], next_step: "y", caution: "" }), null);
  assert.equal(sanitizeDecision("lixo"), null);
});

test("decidir: nunca decide pela pessoa, sem recomendar investimento, crise vem antes da IA", () => {
  assert.match(DECISION_INSTRUCTIONS, /Nunca decida pela pessoa/);
  assert.match(DECISION_INSTRUCTIONS, /não recomende produtos, ativos ou investimentos/);
  const route = read("src/app/api/mika/decide/route.ts");
  assert.ok(route.indexOf("phraseRisk(") < route.indexOf("checkConciergeRateLimit(auth.user.id)"));
  assert.ok(route.indexOf("checkConciergeRateLimit(auth.user.id)") < route.indexOf("client.responses.create"));
  const card = read("src/app/resolve/decide-card.tsx");
  assert.match(card, /href="tel:188"/);
  assert.match(card, /a decisão é sua/);
});
