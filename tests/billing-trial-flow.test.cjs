const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const ts = require("typescript");
const root = path.join(__dirname, "..");
const read = p => fs.readFileSync(path.join(root, p), "utf8");

function load(rel, mocks = {}) {
  const js = ts.transpileModule(read(rel), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  const mod = { exports: {} };
  new Function("require", "module", "exports", js)(n => n in mocks ? mocks[n] : require(n), mod, mod.exports);
  return mod.exports;
}
const rules = load("src/lib/billing/trial-rules.ts");
const plans = load("src/lib/billing/plans.ts");
const U = "u1", CUS = "cus_1";

/** Tiny in-memory stand-in for the Supabase admin client. */
function fakeDb(tables) {
  const calls = [];
  const from = name => {
    const rows = tables[name] ??= [];
    const filters = []; let op = "select", patch = null, head = false;
    const run = () => {
      const hit = rows.filter(r => filters.every(f => f(r)));
      if (op === "update") hit.forEach(r => Object.assign(r, patch));
      if (op === "insert") rows.push({ ...patch });
      if (op === "upsert") { const old = rows.find(r => r.user_id === patch.user_id); if (old) Object.assign(old, patch); else rows.push({ ...patch }); }
      return { data: hit.map(r => ({ ...r })), count: hit.length, error: null, head };
    };
    const q = {
      select: (_c, o) => { head = Boolean(o?.head); return q; }, eq: (k, v) => (filters.push(r => (r[k] ?? null) === v), q), is: (k, v) => (filters.push(r => (r[k] ?? null) === v), q),
      not: (k, _o, v) => (filters.push(r => (r[k] ?? null) !== v), q), limit: () => q, order: () => q,
      update: p => (op = "update", patch = p, q), insert: p => (op = "insert", patch = p, q), upsert: p => (op = "upsert", patch = p, q),
      maybeSingle: async () => { const r = run(); return { data: r.data[0] ?? null, error: null }; },
      then: (ok, bad) => Promise.resolve(run()).then(ok, bad),
    };
    return q;
  };
  return { tables, calls, from,
    auth: { admin: { getUserById: async id => ({ data: { user: { id, email: "pessoa@example.com" } } }) } },
    rpc: async (fn, a) => {
      calls.push([fn, a]);
      if (fn === "myryra_billing_start_trial") { tables.myryra_billing_trials.find(t => t.user_id === a.p_user).asaas_subscription_id = a.p_subscription_id; tables.asaas_subscription_links.push({ asaas_subscription_id: a.p_subscription_id, user_id: a.p_user, canceled_at: null }); }
      if (fn === "myryra_billing_mark_canceled") tables.asaas_subscription_links.find(l => l.asaas_subscription_id === a.p_subscription_id).canceled_at = "now";
      return { error: null };
    } };
}
function trialLib(db, asaas) {
  return load("src/lib/billing/trial.ts", { "server-only": {}, "@/lib/supabase/admin": { createSupabaseAdmin: () => db }, "@/lib/billing/asaas": { asaasApi: asaas }, "@/lib/billing/plans": plans, "@/lib/billing/trial-rules": rules });
}
const sub = (o = {}) => ({ id: "sub_new", customer: CUS, status: "ACTIVE", billingType: "CREDIT_CARD", cycle: "MONTHLY", value: 29.9, nextDueDate: "2027-01-29", ...o });
const reserved = (o = {}) => ({ user_id: U, plan_id: "pro", cycle: "MONTHLY", asaas_customer_id: CUS, trial_ends_on: "2026-12-28", checkout_id: "chk-1", asaas_subscription_id: null, ...o });
const silent = async fn => { const e = console.error; console.error = () => {}; try { return await fn(); } finally { console.error = e; } };

test("vincula mesmo depois de o Asaas avançar o nextDueDate para a cobrança seguinte", async () => {
  const db = fakeDb({ myryra_billing_trials: [reserved()], asaas_subscription_links: [] });
  const lib = trialLib(db, async (_m, p) => p.includes("/payments") ? { data: [{ dueDate: "2026-12-29" }] } : { data: [sub()] });
  assert.equal(await lib.linkTrialForCustomer(CUS), true);
  assert.equal(db.calls[0][1].p_subscription_id, "sub_new");
});

test("não vincula cobrança em outra data, valor, cartão ou cliente", () => {
  const e = { customerId: CUS, cycle: "MONTHLY", chargeOn: "2026-12-29", value: 29.9 };
  assert.ok(rules.isTrialCandidate(sub(), e));
  for (const bad of [{ value: 49.9 }, { billingType: "PIX" }, { customer: "cus_2" }, { status: "INACTIVE" }, { deleted: true }, { cycle: "YEARLY" }]) assert.ok(!rules.isTrialCandidate(sub(bad), e), JSON.stringify(bad));
  assert.ok(!rules.firstChargeMatches(sub(), [{ dueDate: "2026-12-22" }, { dueDate: "2026-12-29" }], "2026-12-29"));
  assert.ok(rules.firstChargeMatches(sub({ nextDueDate: "2026-12-29" }), [], "2026-12-29"));
});

test("assinatura antiga não paga é cancelada quando o teste começa", async () => {
  const db = fakeDb({ myryra_billing_trials: [reserved()], asaas_subscription_links: [{ asaas_subscription_id: "sub_old", user_id: U, canceled_at: null }] });
  const deleted = [];
  const lib = trialLib(db, async (m, p) => { if (m === "DELETE") { deleted.push(p); return {}; } return p.includes("/payments") ? { data: [{ dueDate: "2026-12-29" }] } : { data: [sub({ id: "sub_old" }), sub()] }; });
  assert.equal(await lib.linkTrialSubscription(U), true);
  assert.deepEqual(deleted, ["/subscriptions/sub_old"]);
});

test("página de teste aberta é fechada antes de abrir outra; falha incerta interrompe", async () => {
  const db = fakeDb({ myryra_billing_trials: [reserved()], asaas_subscription_links: [] });
  const seen = [];
  const lib = trialLib(db, async (m, p) => { seen.push(m + " " + p); if (p.endsWith("/cancel")) throw new Error("Asaas respondeu 400."); return { data: [] }; });
  assert.equal(await lib.closeOpenTrialCheckout(U), false);
  assert.equal(seen[0], "POST /checkouts/chk-1/cancel");
  assert.equal(db.tables.myryra_billing_trials[0].checkout_id, null);
  const db2 = fakeDb({ myryra_billing_trials: [reserved()], asaas_subscription_links: [] });
  await assert.rejects(trialLib(db2, async () => { throw new Error("Asaas respondeu 503."); }).closeOpenTrialCheckout(U));
  assert.equal(db2.tables.myryra_billing_trials[0].checkout_id, "chk-1");
});

test("abre o checkout com a 1ª cobrança no 8º dia, só com as regras de plano ligadas", async () => {
  const keep = { ...process.env };
  try {
    Object.assign(process.env, { BILLING_TRIAL_ENABLED: "true", BILLING_TRIAL_HMAC_KEY: "k" }); delete process.env.BILLING_ENTITLEMENTS_ENABLED;
    const db = fakeDb({ asaas_customer_links: [{ user_id: U, asaas_customer_id: CUS }] });
    let sent;
    const lib = trialLib(db, async (_m, p, b) => { if (p === "/checkouts") { sent = b; return { id: "chk-9", link: "https://sandbox.asaas.com/checkoutSession/show/chk-9" }; } return { data: [] }; });
    assert.equal(lib.trialEnabled(), false);
    process.env.BILLING_ENTITLEMENTS_ENABLED = "true";
    const input = { userId: U, email: "a@b.c", name: "Ana Lima", cpfCnpj: "1", plan: "premium", cycle: "YEARLY" };
    assert.match((await lib.startTrial(input)).link, /chk-9/);
    assert.equal(sent.subscription.nextDueDate, lib.trialChargeDate());
    assert.equal(sent.items[0].value, 499);
    assert.equal(db.tables.myryra_billing_trials[0].checkout_id, "chk-9");
    assert.doesNotMatch(JSON.stringify(db.tables.myryra_billing_trials), /"cpfCnpj"/);
    db.tables.billing_subscriptions = [{ user_id: "u2", provider: "paddle" }];
    assert.equal((await lib.trialStatus("u2")).eligible, false);
  } finally { process.env = keep; }
});

test("e-mail 2 dias antes: uma vez, não para quem cancelou, e tenta de novo se falhar", async () => {
  const keep = process.env.RESEND_API_KEY, realFetch = globalThis.fetch; process.env.RESEND_API_KEY = "x";
  try {
    const now = Date.parse("2026-12-27T14:00:00Z"); // 11h em São Paulo; cobrança em 29/12
    const db = fakeDb({ myryra_billing_trials: [reserved({ asaas_subscription_id: "sub_a" }), reserved({ user_id: "u2", asaas_subscription_id: "sub_b" })],
      asaas_subscription_links: [{ asaas_subscription_id: "sub_a", canceled_at: null }, { asaas_subscription_id: "sub_b", canceled_at: "x" }] });
    const lib = trialLib(db, async () => ({}));
    const mails = []; let ok = false;
    globalThis.fetch = async (_u, o) => { mails.push(JSON.parse(o.body)); return { ok }; };
    assert.equal(await silent(() => lib.remindTrialsEnding(db, now)), 0);
    ok = true;
    assert.equal(await lib.remindTrialsEnding(db, now), 1);
    assert.equal(await lib.remindTrialsEnding(db, now), 0);
    assert.equal(mails.length, 2);
    assert.match(mails[1].text, /29\/12\/2026[\s\S]*R\$\s?29,90[\s\S]*Cancele até 28\/12\/2026/);
    assert.equal(await lib.remindTrialsEnding(db, Date.parse("2026-12-27T08:00:00Z")), 0); // 5h
  } finally { globalThis.fetch = realFetch; if (keep === undefined) delete process.env.RESEND_API_KEY; else process.env.RESEND_API_KEY = keep; }
});

test("quem está em teste consegue cancelar, e o webhook usa a 1ª cobrança criada", () => {
  const panel = read("src/app/planos/subscription-panel.tsx");
  assert.match(panel, /status === "active" \|\| trialing\) && !data\.subscription\.cancelAtPeriodEnd/);
  assert.match(panel, /Cancelar o teste grátis/);
  const hook = read("src/app/api/billing/webhooks/asaas/route.ts");
  assert.match(hook, /PAYMENT_\(CREATED\|CONFIRMED\|RECEIVED\)/);
  assert.ok(hook.indexOf("await linkTrialForCustomer(") < hook.indexOf("await activateVerifiedPayment("));
  const allowed = new RegExp(read("src/lib/billing/asaas.ts").match(/const ALLOWED = \/(.+)\/;/)[1]);
  assert.ok(allowed.test("/checkouts/131ca662-56c8/cancel"));
  assert.ok(!allowed.test("/checkouts/../transfers"));
  assert.match(read("src/app/planos/pricing-cards.tsx"), /avisamos no seu e-mail/);
});
