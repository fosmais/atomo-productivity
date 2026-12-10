const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const read = p => fs.readFileSync(path.join(__dirname, "..", p), "utf8");
const m = require("../src/lib/engagement/momentum.ts");
const now = Date.parse("2026-12-10T13:00:00Z"); // quinta, 10h em SP

test("semanas seguidas: perder um dia não zera; a semana atual ainda aberta não quebra", () => {
  assert.equal(m.weeksStreak(["2026-12-02T12:00:00Z", "2026-11-25T12:00:00Z", "2026-11-18T12:00:00Z"], now), 3);
  assert.equal(m.weeksStreak(["2026-12-09T12:00:00Z", "2026-11-25T12:00:00Z"], now), 1);
  assert.equal(m.weeksStreak([], now), 0);
  assert.deepEqual([m.medalFor(1).next.name, m.medalFor(5).earned.name, m.medalFor(12).next], ["Bronze", "Prata", null]);
});

test("voltar rápido: lembra com carinho entre 2 e 10 dias, depois para de insistir", () => {
  assert.equal(m.isComeback(m.idleDays(["2026-12-07T12:00:00Z"], now)), true);
  assert.equal(m.isComeback(m.idleDays(["2026-12-09T20:00:00Z"], now)), false);
  assert.equal(m.isComeback(m.idleDays(["2026-11-20T12:00:00Z"], now)), false);
  assert.equal(m.isComeback(null), false);
});

test("piloto automático: missões atrasadas vão para hoje, amanhã... uma por dia", () => {
  const plan = m.reschedulePlan([{ id: "b", due_at: "2026-12-05T15:00:00Z" }, { id: "a", due_at: "2026-12-01T15:00:00Z" }], now);
  assert.deepEqual([...plan], [["a", "2026-12-10T15:00:00.000Z"], ["b", "2026-12-11T15:00:00.000Z"]]);
});

test("dispatch: piloto às 5h para jornadas com autopilot; check-in às 20h, 1 por dia, só com consentimento", () => {
  const d = read("src/app/api/push/dispatch/route.ts");
  assert.match(d, /getUTCHours\(\) === 5\)/);
  assert.match(d, /\.eq\("autopilot", true\)/);
  assert.match(d, /localNow\.getUTCHours\(\) === 20\)/);
  assert.match(d, /kind: "companion", ref: today/);
  assert.match(d, /p\.proactive !== false && p\.consented_at && p\.adult_confirmed/);
  assert.match(read("supabase/migrations/20261210120000_engagement_autopilot.sql"), /'lesson','companion','price_check'\]/);
  assert.match(read("src/components/mika-help-desk.tsx"), /window\.location\.hash === "#conversar"/);
});
