const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const ts = require("typescript");
const read = p => fs.readFileSync(p, "utf8");
function loadTs(rel, fakes = {}) {
  const out = ts.transpileModule(read(rel), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true }, fileName: rel }).outputText;
  const mod = { exports: {} };
  new Function("require", "module", "exports", out)(n => fakes[n] ?? require(n), mod, mod.exports);
  return mod.exports;
}
const rules = loadTs("src/lib/steps/rules.ts");
const SECRET = "s".repeat(40), ID = "11111111-1111-4111-8111-111111111111", OTHER = "22222222-2222-4222-8222-222222222222";

test("the reminder link opens only its own step", () => {
  const t = rules.stepToken(ID, SECRET);
  assert.ok(rules.validStepToken(ID, t, SECRET));
  assert.ok(!rules.validStepToken(OTHER, t, SECRET));
  for (const bad of [undefined, null, "", "x", [t], t + "a"]) assert.ok(!rules.validStepToken(ID, bad, SECRET));
  assert.ok(!rules.validStepToken(ID, rules.stepToken(ID, ""), "")); // no secret configured: never valid
});

test("the e-mail says what, when and how to stop; a title cannot break the header", () => {
  const m = rules.stepEmail({ id: ID, title: "Marcar o dentista\r\nBcc: x@y.z", startsAt: "2026-12-31T12:00:00Z", firstName: "Ana" }, SECRET);
  assert.ok(!/[\r\n]/.test(m.subject)); assert.match(m.text, /São 09:00/); assert.match(m.text, /\/passo\/1{8}/); assert.match(m.text, /email-off\?t=/);
  assert.equal(m.headers["List-Unsubscribe-Post"], "List-Unsubscribe=One-Click");
});

test("quick times are always ahead, at any hour of the day", () => {
  const { quickTimes, localInput } = loadTs("src/lib/steps/times.ts");
  for (let h = 0; h < 24; h++) for (const m of [0, 59]) {
    const now = new Date(2026, 11, 31, h, m);
    const list = quickTimes(now);
    assert.equal(list.length, 3);
    for (const x of list) assert.ok(x.at > now, `${h}:${m} ${x.id}`);
    assert.equal(new Set(list.map(x => x.at.getTime())).size, 3);
  }
  assert.equal(localInput(new Date(2027, 0, 5, 9, 5)), "2027-01-05T09:05");
});

function fakeAdmin({ due, push = [], chat = null, user }) {
  const calls = [];
  return { calls, rpc: async (n, a) => { calls.push([n, a]); return { data: n === "myryra_steps_claim_due" ? due : null, error: null }; },
    auth: { admin: { getUserById: async () => ({ data: { user } }) } },
    from: t => { const q = { select: () => q, eq: () => q, delete: () => q, limit: async () => ({ data: push }), maybeSingle: async () => ({ data: t.includes("telegram") ? chat : null }) }; return q; } };
}
const send = o => loadTs("src/lib/steps/send.ts", {
  "server-only": {}, "@/lib/push/web-push": { pushConfigured: () => true, sendPush: async () => o.pushOk ? { ok: true } : { ok: false } },
  "@/lib/telegram/bot": { telegramConfigured: () => true, sendText: async () => o.tgOk ?? true }, "@/lib/reminders/plan": loadTs("src/lib/reminders/plan.ts"), "@/lib/steps/rules": rules,
});
const STEP = { id: ID, owner_id: OTHER, title: "Marcar o dentista", starts_at: "2026-12-31T12:00:00Z", email: true };
const USER = { email: "ana@example.com", email_confirmed_at: "2026-12-01", user_metadata: { full_name: "Ana Lima" } };

test("someone with no notifications at all is reached by e-mail", async () => {
  process.env.PUSH_CRON_SECRET = SECRET; process.env.RESEND_API_KEY = "k";
  const sent = []; const real = global.fetch;
  global.fetch = async (_u, i) => { sent.push(JSON.parse(i.body)); return { ok: true }; };
  try {
    const a = fakeAdmin({ due: [STEP], user: USER });
    assert.deepEqual(await send({}).runSteps(a), { due: 1, reached: 1, emails: 1 });
    assert.deepEqual(sent[0].to, ["ana@example.com"]); assert.match(sent[0].text, /^Oi, Ana!/);
    assert.ok(a.calls.some(([n]) => n === "myryra_step_reached"));
    // not asked for, or not confirmed: no e-mail, and it does not count as reached
    for (const [due, user] of [[{ ...STEP, email: false }, USER], [STEP, { ...USER, email_confirmed_at: null }]]) {
      const b = fakeAdmin({ due: [due], user });
      assert.deepEqual(await send({}).runSteps(b), { due: 1, reached: 0, emails: 0 });
      assert.ok(!b.calls.some(([n]) => n === "myryra_step_reached"));
    }
    assert.equal(sent.length, 1);
    assert.equal((await send({ pushOk: true }).runSteps(fakeAdmin({ due: [{ ...STEP, email: false }], push: [{ id: "d" }], user: USER }))).reached, 1);
    assert.equal((await send({}).runSteps(fakeAdmin({ due: [{ ...STEP, email: false }], chat: { chat_id: "1" }, user: USER }))).reached, 1);
  } finally { global.fetch = real; }
});

test("steps run before the 'nobody has push' exits, and never repeat as 'em 15 min'", () => {
  const d = read("src/app/api/push/dispatch/route.ts");
  assert.ok(d.indexOf("await runSteps(admin)") < d.indexOf('skipped: "not_configured"'));
  assert.ok(d.indexOf('from("myryra_steps").select("event_id")') < d.indexOf("startsSoon(e.starts_at"));
});

test("only empty accounts see the first-day screen; there is always a way out", () => {
  const p = read("src/app/hoje/page.tsx");
  assert.match(p, /!steps\.error && !tasks\.error && !events\.error/);
  assert.match(p, /!deals && !firstDream && !dealWaiting/);
  assert.match(read("src/app/hoje/first-day.tsx"), /href="\/hoje\?dia=1"/);
});

test("links in messages never act on GET; actions need the link or the owner's session", () => {
  const off = read("src/app/api/steps/[id]/email-off/route.ts");
  assert.ok(!off.slice(off.indexOf("function GET"), off.indexOf("function POST")).includes("rpc("));
  const act = read("src/app/api/steps/[id]/route.ts");
  assert.ok(act.indexOf("requireUser()") < act.indexOf("myryra_step_act")); assert.match(act, /eq\("owner_id", auth\.user\.id\)/);
  const { safeReturnPath } = loadTs("src/lib/auth/safe-return.ts");
  assert.equal(safeReturnPath(`/passo/${ID}`), `/passo/${ID}`);
  for (const bad of [`/passo/${ID}/x`, "/passo/../dono", `//evil.example/passo/${ID}`]) assert.equal(safeReturnPath(bad), null);
});
