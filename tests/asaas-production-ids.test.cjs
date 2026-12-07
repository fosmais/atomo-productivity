const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const read = p => fs.readFileSync(p, "utf8");
test("Asaas production ids with underscores are accepted everywhere", () => {
  const id = "pay_0_lfhfrcq59qz31j";
  assert.match(id, /^pay_[A-Za-z0-9_-]+$/);
  for (const f of ["src/lib/billing/checkout.ts", "src/lib/billing/asaas.ts", "src/app/api/billing/webhooks/asaas/route.ts"])
    assert.doesNotMatch(read(f), /(pay|sub|cus)_\[A-Za-z0-9\]\+/, f);
  const allowed = read("src/lib/billing/asaas.ts").match(/const ALLOWED = (\/.*\/);/)[1];
  assert.ok(new RegExp(allowed.slice(1, -1)).test(`/payments/${id}`));
  assert.match(read("supabase/migrations/20261207010000_asaas_production_ids.sql"), /\^pay_\[A-Za-z0-9_-\]\{1,96\}\$/);
});
