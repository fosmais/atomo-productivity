const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const read = p => fs.readFileSync(p, "utf8");

// "Eu clico e não vai para lugar nenhum": every refusal is visible to the person and traceable in the logs.
test("checkout: toda recusa deixa o motivo no log (sem dados pessoais)", () => {
  const r = read("src/app/api/billing/checkout/route.ts");
  assert.match(r, /\("\[billing-checkout\] refused", \{ status, reason \}\)/);
  for (const reason of ["android_app", "checkout_disabled", "plan_cycle", "name", "document", "renewal_terms", "legal_acceptance", "email", "already_active"])
    assert.match(r, new RegExp(`refuse\\(\\d{3}, "${reason}"`), reason);
  assert.match(r, /reason: "auth"/);
  assert.doesNotMatch(r, /console\.\w+\([^)]*cpf/i);
});

test("tela: erro destacado com o código, tempo-limite de 25 s, volta para /planos no login e link reserva para o pagamento", () => {
  const ui = read("src/app/planos/pricing-cards.tsx");
  assert.match(ui, /window\.setTimeout\(\(\) => ctrl\.abort\(\), 25_000\)/);
  assert.match(ui, /window\.location\.assign\("\/login\?next=%2Fplanos"\)/);
  assert.match(ui, /id="checkout-error" role="alert"/);
  assert.match(ui, /Não abriu\? Toque aqui para ir ao pagamento/);
  assert.match(ui, /max-h-\[92dvh\] w-full max-w-md overflow-y-auto/);
});
