const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const crypto = require("node:crypto");
const ts = require("typescript");
const read = p => fs.readFileSync(p, "utf8");
function loadPaddle() {
  const src = read("src/lib/billing/paddle.ts").replace('import "server-only";', "");
  const out = ts.transpileModule(src, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  const mod = { exports: {} };
  const req = id => id === "@/lib/supabase/admin" ? { createSupabaseAdmin: () => { throw new Error("no db in tests"); } } : require(id);
  new Function("require", "module", "exports", out)(req, mod, mod.exports);
  return mod.exports;
}
const P = "pri_01" + "a".repeat(24), Y = "pri_01" + "b".repeat(24), PM = "pri_01" + "c".repeat(24), PY = "pri_01" + "d".repeat(24);
Object.assign(process.env, { PADDLE_PRICE_PRO_MONTHLY: P, PADDLE_PRICE_PRO_YEARLY: Y, PADDLE_PRICE_PREMIUM_MONTHLY: PM, PADDLE_PRICE_PREMIUM_YEARLY: PY });
const p = loadPaddle();
const SECRET = "pdl_ntfset_test_secret_value";
const sign = (body, ts) => `ts=${ts};h1=${crypto.createHmac("sha256", SECRET).update(`${ts}:${body}`).digest("hex")}`;

test("webhook signature: valid accepted; forged, altered or stale rejected", () => {
  const now = Date.parse("2026-12-17T18:00:00Z"), ts = Math.floor(now / 1000), body = '{"event_id":"evt_1"}';
  assert.equal(p.validPaddleSignature(sign(body, ts), body, SECRET, now), true);
  assert.equal(p.validPaddleSignature(sign(body, ts), body + " ", SECRET, now), false);
  assert.equal(p.validPaddleSignature(sign(body, ts), body, "other_secret_value", now), false);
  assert.equal(p.validPaddleSignature(sign(body, ts - 600), body, SECRET, now), false);
  assert.equal(p.validPaddleSignature(null, body, SECRET, now), false);
  assert.equal(p.validPaddleSignature(`ts=${ts};h1=zz`, body, SECRET, now), false);
});

test("prices map back to plan and cycle; unknown prices grant nothing", () => {
  assert.deepEqual(p.planForPrice(Y), { plan: "pro", cycle: "YEARLY" });
  assert.deepEqual(p.planForPrice(PM), { plan: "premium", cycle: "MONTHLY" });
  assert.equal(p.planForPrice("pri_01" + "z".repeat(24)), null);
});

test("subscription mapping: active gets 3-day grace; scheduled cancel keeps access; bad user ignored", () => {
  const now = Date.parse("2026-12-17T18:00:00Z");
  const base = { id: "sub_01" + "e".repeat(24), status: "active", custom_data: { user_id: "11111111-2222-4333-8444-555555555555" },
    items: [{ price: { id: PM } }], current_billing_period: { ends_at: "2027-01-17T18:00:00Z" } };
  const m = p.mapPaddleSubscription(base, now);
  assert.equal(m.row.plan_id, "premium");
  assert.equal(m.row.provider, "paddle");
  assert.equal(m.row.status, "active");
  assert.equal(m.row.current_period_end, "2027-01-20T18:00:00.000Z");
  assert.equal(m.row.cancel_at_period_end, false);
  assert.equal(p.mapPaddleSubscription({ ...base, scheduled_change: { action: "cancel" } }, now).row.cancel_at_period_end, true);
  assert.equal(p.mapPaddleSubscription({ ...base, status: "paused" }, now).row.status, "inactive");
  assert.equal(p.mapPaddleSubscription({ ...base, custom_data: { user_id: "x" } }, now), null);
  assert.equal(p.mapPaddleSubscription({ ...base, items: [{ price: { id: "pri_01" + "z".repeat(24) } }] }, now), null);
});

test("webhook: signature first, once per event, plan only from Paddle's API", () => {
  const w = read("src/app/api/billing/paddle/webhook/route.ts");
  assert.ok(w.indexOf("validPaddleSignature") < w.indexOf("JSON.parse(raw)"));
  assert.match(w, /from\("billing_webhook_events"\)\.insert\(\{ provider: "paddle"/);
  assert.match(w, /syncPaddleSubscription\(subscriptionId\)/);
  assert.match(w, /delete\(\)\.eq\("provider", "paddle"\)/); // failure lets Paddle retry
  const lib = read("src/lib/billing/paddle.ts");
  assert.match(lib, /paddleApi\("GET", `\/subscriptions\/\$\{subscriptionId\}`\)/);
  assert.match(lib, /if \(otherActive && !paddleActive\) return "ignored"/);
});

test("checkout needs a signed-in person, a valid plan and refuses buying the same plan twice", () => {
  const c = read("src/app/api/billing/paddle/checkout/route.ts");
  assert.match(c, /requireUser\(\)/);
  assert.match(c, /customData: \{ user_id: auth\.user\.id \}/);
  assert.match(c, /status: 409/);
  assert.doesNotMatch(c, /PADDLE_API_KEY/); // the browser never sees the API key
  const cfg = read("src/app/api/billing/paddle/config/route.ts");
  assert.doesNotMatch(cfg, /PADDLE_API_KEY|WEBHOOK_SECRET|token/);
});

test("planos: currency switch, Paddle overlay, cancel routed by provider, migration", () => {
  const ui = read("src/app/planos/pricing-cards.tsx");
  assert.match(ui, /https:\/\/cdn\.paddle\.com\/paddle\/v2\/paddle\.js/);
  assert.match(ui, /🌎 Internacional · US\$/);
  assert.match(ui, /const international = currency === "USD" && usd !== null && !inAndroidApp/);
  assert.match(read("src/app/api/billing/subscription/cancel/route.ts"), /if \(sub\?\.provider === "paddle"\)[\s\S]*cancelPaddleSubscription/);
  assert.match(read("next.config.ts"), /payment=\(self "https:\/\/buy\.paddle\.com" "https:\/\/sandbox-buy\.paddle\.com"\)/);
  const mig = read("supabase/migrations/20261217200000_paddle_provider.sql");
  assert.match(mig, /'asaas','referral','paddle'/);
  assert.match(mig, /'mercado_pago','stripe','asaas','paddle'/);
});

test("settings pasted with spaces, quotes or TRUE still count; diagnostic shows booleans only to the owner", () => {
  const keep = { ...process.env };
  Object.assign(process.env, {
    PADDLE_CHECKOUT_ENABLED: " TRUE\n", PADDLE_ENV: "production",
    PADDLE_API_KEY: ' "pdl_live_apikey_01abcdefghijklmnopqrstuvwx_ABCdef" ',
    PADDLE_NOTIFICATION_WEBHOOK_SECRET: "pdl_ntfset_01abcdefghij_KLMNOP ",
    PADDLE_CLIENT_TOKEN: "live_7d279f61a3499fed520f7cd8c08\n",
  });
  const q = loadPaddle();
  const c = q.paddleChecks();
  assert.deepEqual(c, { enabledFlag: true, apiKey: true, webhookSecret: true, clientToken: true, prices: true, environment: "production", keyMatchesEnvironment: true });
  assert.equal(q.paddleReady(), true);
  process.env.PADDLE_ENV = "sandbox";
  assert.equal(loadPaddle().paddleChecks().keyMatchesEnvironment, false);
  process.env = keep;
  const status = read("src/app/api/billing/paddle/status/route.ts");
  assert.match(status, /hasUnlimitedAccess\(auth\.user\.id\)/);
  assert.match(status, /NextResponse\.json\(paddleChecks\(\)/);
  assert.match(read("src/app/api/billing/paddle/config/route.ts"), /await connection\(\)/);
});
