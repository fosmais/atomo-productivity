const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const e = require("../src/lib/finance/edit.ts");
const kinds = ["income", "expense"];
test("valor em reais vira centavos exatos e volta igual ao campo", () => {
  for (const [s, c] of [["3.999,00", 399900], ["R$ 10,5", 1050], ["0,01", 1], ["1234.56", 123456], ["19,99", 1999]]) assert.equal(e.positiveCents(s), c, s);
  for (const s of ["", "0", "-5", "12,345", "abc", "1000000001,00"]) assert.equal(e.positiveCents(s), null, s);
  for (const c of [1, 99, 1005, 399900, 100000000000]) assert.equal(e.positiveCents(e.centsToInput(c)), c);
});
test("edição inválida é recusada antes do banco", () => {
  const ok = { name: " Mercado ", amount: "10,00", choice: "expense" };
  assert.deepEqual(e.checkEdit(ok, kinds), { name: "Mercado", cents: 1000, choice: "expense", date: null });
  for (const bad of [{ name: " " }, { name: "x".repeat(101) }, { amount: "0" }, { choice: "outro" }, { date: "2026-02-31" }, { date: "" }]) assert.ok("error" in e.checkEdit({ ...ok, ...bad }, kinds), JSON.stringify(bad));
  assert.equal(e.checkEdit({ ...ok, date: "2028-02-29" }, kinds).date, "2028-02-29");
});
test("a gravação é só do dono e nunca muda user_id", () => {
  for (const f of ["myryra-finance-starter", "finance-subscriptions"]) {
    const s = fs.readFileSync(`src/app/dashboard/${f}.tsx`, "utf8");
    const u = s.match(/\.update\(\{ (?:description|title)[^}]*\}\)\s*\.eq\("id", [\w.]+\)\.eq\("user_id", auth\.user\.id\)/);
    assert.ok(u, f); assert.doesNotMatch(u[0].split(".eq")[0], /user_id/);
  }
});
