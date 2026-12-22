const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const ts = require("typescript");
const m = require("../src/lib/dreams/movement.ts");
const J = "10000000-0000-4000-8000-00000000000a", id = i => `20000000-0000-4000-8000-${String(i).padStart(12, "0")}`;

function api({ steps = 94, cost = 1000, goal = null, eventError = null } = {}) {
  const db = {
    myryra_journeys: [{ id: J, owner_id: "ana", title: "Confeitaria", status: "active", target_date: null }],
    myryra_journey_missions: Array.from({ length: steps }, (_, i) => ({ id: id(i), journey_id: J, title: `Etapa ${i + 1}`, status: i < 4 ? "completed" : "pending" })),
    myryra_dream_step_plans: Array.from({ length: steps }, (_, i) => ({ mission_id: id(i), journey_id: J, cost_cents: cost, small_action: "Ligar para a loja", action_minutes: 10 })),
    myryra_dream_money: goal ? [{ journey_id: J, finance_goal_id: goal.id }] : [], myryra_finance_goals: goal ? [goal] : [], events: [],
  };
  const from = table => {
    const where = []; let cap = Infinity, add = null, patch = null;
    const exec = () => {
      if (add) { if (table === "events" && eventError) return { data: null, error: eventError }; const row = { id: "g1", ...add }; db[table].push(row); return { data: [row], error: null }; }
      const rows = db[table].filter(r => where.every(([k, v]) => r[k] === v)).slice(0, cap); if (patch) rows.forEach(r => Object.assign(r, patch)); return { data: rows, error: null };
    };
    const one = async () => { const r = exec(); return { data: r.data?.[0] ?? null, error: r.error }; };
    const q = { select: () => q, eq: (k, v) => (where.push([k, v]), q), is: () => q, gte: () => q, order: () => q, limit: n => (cap = n, q), insert: r => (add = r, q), upsert: r => (add = r, q), update: r => (patch = r, q), single: one, maybeSingle: one, then: (a, b) => Promise.resolve(exec()).then(a, b) };
    return q;
  };
  const mod = { exports: {} };
  const code = ts.transpileModule(fs.readFileSync("src/app/api/journeys/[journeyId]/movement/route.ts", "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  new Function("module", "exports", "require", code)(mod, mod.exports, n => ({
    "next/server": { NextResponse: class { static json(b, i) { return { body: b, status: i?.status ?? 200 }; } } }, "@/lib/dreams/movement": m,
    "@/lib/supabase/route-auth": { noStore: {}, uuidPattern: /^[0-9a-f-]{36}$/, readSmallJson: async r => r, requireUser: async () => ({ user: { id: "ana" }, supabase: { from } }) } })[n]);
  const ctx = { params: Promise.resolve({ journeyId: J }) };
  return { db, get: () => mod.exports.GET({}, ctx), post: b => mod.exports.POST(b, ctx) };
}

test("jornada de 94 etapas: todas entram no total e no cofrinho", async () => {
  const a = api(); const r = await a.get();
  assert.equal(r.body.steps.length, 94); assert.equal(r.body.summary.totalCents, 94_000); assert.equal(r.body.summary.remainingCents, 90_000);
  await a.post({ action: "goal" }); assert.equal(a.db.myryra_finance_goals[0].target_cents, 90_000);
});
test("total acima do limite é explicado; horário ocupado não vira erro genérico", async () => {
  const big = await api({ cost: 10_000_000_000 }).post({ action: "goal" }); assert.equal(big.status, 400); assert.match(big.body.error, /limite/);
  const busy = await api({ eventError: { code: "23P01" } }).post({ action: "agenda", missionId: id(5), startsAt: new Date(Date.now() + 3_600_000).toISOString() });
  assert.equal(busy.status, 409); assert.match(busy.body.error, /já tem um compromisso/);
});
test("etapas abertas primeiro, com o número original; salvamento em partes de até 30", () => {
  const o = m.ordered([{ id: "a", status: "completed" }, { id: "b", status: "pending" }, { id: "c", status: "completed" }]);
  assert.deepEqual(o.map(x => [x.step.id, x.number]), [["b", 2], ["a", 1], ["c", 3]]);
  assert.deepEqual(m.chunks(Array.from({ length: 65 }, (_, i) => i), m.MAX_STEPS).map(c => c.length), [30, 30, 5]);
});
test("o tempo sugerido sempre existe no menu", () => {
  for (const [n, want] of [[8, 10], [12, 10], [13, 15], [5, 5], [50, 60]]) assert.equal(m.snapMinutes(n), want, String(n));
  assert.match(fs.readFileSync("src/app/api/journeys/[journeyId]/movement/suggest/route.ts", "utf8"), /snapMinutes\(minutesOf/);
});
