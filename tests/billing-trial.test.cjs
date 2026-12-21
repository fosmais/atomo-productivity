const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const read = p => fs.readFileSync(path.join(__dirname, "..", p), "utf8");

test("teste grátis: fechado por padrão, cartão no Asaas, 1ª cobrança no 8º dia", () => {
  const lib = read("src/lib/billing/trial.ts");
  assert.match(lib, /process\.env\.BILLING_TRIAL_ENABLED === "true"/);
  assert.match(lib, /billingTypes: \["CREDIT_CARD"\]/);
  assert.match(lib, /chargeTypes: \["RECURRENT"\]/);
  assert.match(lib, /subscription: \{ cycle: input\.cycle, nextDueDate: chargeOn \}/);
  assert.match(lib, /TRIAL_DAYS = 7/);
  assert.match(lib, /createHmac\("sha256"/);
  assert.doesNotMatch(lib, /cpfCnpj: input\.cpfCnpj, plan/); // document never stored in our table
  // Linking re-reads the subscription from Asaas and checks customer, card, cycle, first charge date and value.
  assert.match(lib, /s\.customer === trial\.asaas_customer_id && s\.status === "ACTIVE"[\s\S]*s\.billingType === "CREDIT_CARD"[\s\S]*s\.nextDueDate === chargeOn && Number\(s\.value\) === expected/);
});

test("teste grátis: banco, aviso antes da cobrança e tela", () => {
  const sql = read("supabase/migrations/20261221070000_billing_trial.sql");
  assert.match(sql, /doc_hmac text not null unique/);
  assert.match(sql, /revoke all on public\.myryra_billing_trials from anon, authenticated/);
  assert.match(sql, /grant execute on function public\.myryra_billing_start_trial\(uuid, text, text, text\) to service_role/);
  assert.match(sql, /where not \(public\.billing_subscriptions\.status = 'active'/);
  // never redefine the push_log kinds here: production already allows 'trial' plus newer kinds
  assert.doesNotMatch(sql, /myryra_push_log_kind_check/);
  const dispatch = read("src/app/api/push/dispatch/route.ts");
  assert.match(dispatch, /Seu teste grátis termina em 2 dias/);
  assert.match(dispatch, /if \(!link \|\| link\.canceled_at\) continue;/);
  const ui = read("src/app/planos/pricing-cards.tsx");
  assert.match(ui, /Testar 7 dias grátis/);
  assert.match(ui, /nada é cobrado hoje/);
  assert.match(read("src/app/api/billing/trial/route.ts"), /acceptsTrialTerms !== true/);
});

test("teste grátis: o servidor pode abrir o Checkout do Asaas (/checkouts) e listar assinaturas do cliente", () => {
  const asaas = read("src/lib/billing/asaas.ts");
  const allowed = new RegExp(asaas.match(/const ALLOWED = \/(.+)\/;/)[1]);
  assert.ok(allowed.test("/checkouts"));
  assert.ok(allowed.test("/subscriptions"));
  assert.ok(!allowed.test("/transfers"));
  assert.match(read("src/lib/billing/trial.ts"), /asaasApi\("POST", "\/checkouts"/);
  assert.match(asaas, /method === "GET" && route === "\/subscriptions" && \/\^customer=cus_\[A-Za-z0-9_-\]\+&limit=\\d\{1,3\}\$\/\.test\(query\)/);
});

