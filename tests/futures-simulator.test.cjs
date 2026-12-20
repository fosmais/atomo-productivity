const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const read = p => fs.readFileSync(p, "utf8");

// Roteiro 7/7: Simulador de Futuros como destaque do Premium.

test("simulador: aritmética pura sobre as missões restantes, ritmo 0,5..7 por semana, pausa em dias", () => {
  const f = read("src/lib/life/futures.ts");
  assert.match(f, /Math\.min\(7, Math\.max\(0\.5, input\.perWeek \|\| DEFAULT_PER_WEEK\)\)/);
  assert.match(f, /const days = Math\.max\(0, Math\.ceil\(\(Math\.max\(0, input\.remaining\) \/ perWeek\) \* 7\)\);/);
  for (const id of ["today", "more", "focus", "pause"]) assert.match(f, new RegExp(`id: "${id}"`));
  assert.match(f, /pauseDays: 30/);
  assert.doesNotMatch(f, /fetch\(|openai|anthropic/i);
});

test("Premium: recurso futures_simulator só no Premium; API decide o acesso no servidor e falha fechada", () => {
  const plans = read("src/lib/billing/plans.ts");
  const premium = plans.slice(plans.indexOf("premium: {"));
  const pro = plans.slice(plans.indexOf("pro: {"), plans.indexOf("premium: {"));
  assert.match(premium, /"futures_simulator"/);
  assert.doesNotMatch(pro, /futures_simulator/);
  const r = read("src/app/api/mika/life/route.ts");
  assert.match(r, /if \(!planLimitsEnforced\(\)\) return "full";/);
  assert.match(r, /hasFeature\("futures_simulator"\) \? "full" : "preview"; \} catch \{ return "preview"; \}/);
  assert.match(r, /remaining: pace\.remaining, observedPerWeek: pace\.observedPerWeek/);
});

test("prévia para Free/Pro: só o futuro de hoje aberto, os outros com cadeado e convite ao Premium", () => {
  const ui = read("src/app/journey/futures-simulator.tsx");
  assert.match(ui, /const locked = !full && s\.id !== "today";/);
  assert.match(ui, /disabled=\{!full\}/);
  assert.match(ui, /href="\/planos#premium"/);
  assert.match(read("src/app/journey/life-panel.tsx"), /<FuturesSimulator journeys=\{data\.journeys\} access=\{data\.futures \?\? "preview"\} \/>/);
});

test("página de planos: Simulador de Futuros em destaque no Premium e na comparação; cartões com âncora", () => {
  const p = read("src/app/planos/page.tsx");
  assert.match(p, /"Tudo do Pro", "Simulador de Futuros: veja quando cada sonho chega em cada ritmo"/);
  assert.match(p, /\["Simulador de Futuros", false, false, true\]/);
  assert.match(read("src/app/planos/pricing-cards.tsx"), /<section key=\{plan\.id\} id=\{plan\.id\}/);
});
