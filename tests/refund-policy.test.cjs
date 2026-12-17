const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const read = p => fs.readFileSync(p, "utf8");

test("refund policy page exists, matches the Terms (7 days) and covers Paddle (14 days, Merchant of Record)", () => {
  const doc = read("src/content/legal/refund-2026-12-17.ts");
  assert.match(doc, /até 7 dias corridos a partir da compra e receber o reembolso integral/);
  assert.match(doc, /art\. 49 do Código de Defesa do Consumidor/);
  assert.match(doc, /14 dias corridos a partir da compra/);
  assert.match(doc, /Paddle\.com Market Ltd é a revendedora autorizada \(Merchant of Record\)/);
  assert.match(doc, /In English/);
  assert.match(read("src/content/legal/terms-2026-12-06.ts"), /até 7 dias a partir da compra e receber o reembolso integral/);
  assert.match(read("src/app/reembolso/page.tsx"), /<LegalPage doc=\{refund20261217\}/);
});

test("refund policy is linked from the home footer, /planos and the sitemap", () => {
  assert.match(read("src/app/page.tsx"), /href="\/reembolso"/);
  assert.match(read("src/app/planos/page.tsx"), /href="\/reembolso"/);
  assert.match(read("src/app/sitemap.ts"), /\/reembolso/);
});
