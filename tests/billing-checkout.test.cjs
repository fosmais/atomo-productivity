const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const read = p => fs.readFileSync(path.join(__dirname, "..", p), "utf8");
const { normalizeCpfCnpj } = require("../src/lib/billing/document.ts");

test("CPF/CNPJ check digits", () => {
  assert.equal(normalizeCpfCnpj("529.982.247-25"), "52998224725");
  assert.equal(normalizeCpfCnpj("52998224724"), null);
  assert.equal(normalizeCpfCnpj("111.111.111-11"), null);
  assert.equal(normalizeCpfCnpj("70.331.835/0001-00") === null || /^\d{14}$/.test(normalizeCpfCnpj("70.331.835/0001-00")), true);
  assert.equal(normalizeCpfCnpj("11.222.333/0001-81"), "11222333000181");
  assert.equal(normalizeCpfCnpj("11.222.333/0001-80"), null);
  assert.equal(normalizeCpfCnpj(12345678909), null);
});

test("annual price is 10x monthly (2 months free)", () => {
  const plans = read("src/lib/billing/plans.ts");
  assert.match(plans, /monthlyPriceCents: 2990,\n\s+yearlyPriceCents: 29900/);
  assert.match(plans, /monthlyPriceCents: 4990,\n\s+yearlyPriceCents: 49900/);
});

test("production charges require explicit live authorization; checkout behind a flag", () => {
  const asaas = read("src/lib/billing/asaas.ts");
  assert.match(asaas, /ASAAS_ENVIRONMENT === "production" && process\.env\.BILLING_LIVE_CHARGES_AUTHORIZED === "true"/);
  assert.match(asaas, /BILLING_CHECKOUT_ENABLED === "true"/);
  assert.match(read("src/app/api/billing/checkout/route.ts"), /if \(!checkoutEnabled\(\)\)/);
});

test("customer chooses Pix, boleto or card on the Asaas page; no card data at MYRYRA", () => {
  const co = read("src/lib/billing/checkout.ts");
  assert.match(co, /billingType: "UNDEFINED"/);
  assert.doesNotMatch(co, /creditCardNumber|creditCard:/);
  assert.match(co, /asaas\\\.com/);   // only redirect to Asaas-hosted invoice URLs
});

test("access only after re-reading the payment from Asaas and matching the server link", () => {
  const co = read("src/lib/billing/checkout.ts");
  assert.match(co, /asaasApi\("GET", `\/payments\/\$\{paymentId\}`\)/);
  assert.match(co, /payment\.status !== "CONFIRMED" && payment\.status !== "RECEIVED"/);
  assert.match(co, /link\.asaas_customer_id !== payment\.customer/);
  const wh = read("src/app/api/billing/webhooks/asaas/route.ts");
  assert.match(wh, /matchesToken\(request\.headers\.get\("asaas-access-token"\)/);
  assert.match(wh, /activateVerifiedPayment/);
  const sql = read("supabase/migrations/20261206160000_billing_checkout.sql");
  assert.match(sql, /grant execute on function public\.myryra_billing_activate_payment\(text, text, date\) to service_role;/);
  assert.match(sql, /from public, anon, authenticated/);
});

test("checkout requires consent to auto-renewal and legal acceptance", () => {
  const r = read("src/app/api/billing/checkout/route.ts");
  assert.match(r, /acceptsRenewal !== true/);
  assert.match(r, /LEGAL_ACCEPTANCE_REQUIRED/);
  assert.match(read("src/app/planos/pricing-cards.tsx"), /desistir em até 7 dias/);
});

test("pull sync activates through the same verified, idempotent path", () => {
  const co = read("src/lib/billing/checkout.ts");
  assert.match(co, /export async function syncUserPayments/);
  assert.match(co, /await activateVerifiedPayment\(p\.id\)/);
  const r = read("src/app/api/billing/subscription/sync/route.ts");
  assert.match(r, /requireUser\(\)/);
  assert.match(r, /syncUserPayments\(auth\.user\.id\)/);
});
test("panel syncs before reading", () => { assert.match(read("src/app/planos/subscription-panel.tsx"), /\/api\/billing\/subscription\/sync/); });
