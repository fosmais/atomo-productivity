const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
test("plans page shows the current paid plan instead of 'Assinar'", () => {
  const s = fs.readFileSync("src/app/planos/pricing-cards.tsx", "utf8");
  assert.match(s, /\/api\/billing\/subscription/);
  assert.match(s, /Seu plano atual/);
  assert.match(fs.readFileSync("src/app/planos/subscription-panel.tsx", "utf8"), /id="minha-assinatura"/);
});
