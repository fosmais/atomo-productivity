const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const read = p => fs.readFileSync(path.join(__dirname, "..", p), "utf8");
const { parseSeriesRequest, buildSeries, levelAt } = require("../src/lib/learning/series.ts");

test("trilha de aulas: understands the request instead of refusing", () => {
  const r = parseSeriesRequest("Crie aulas periódicas me avise do intermediário ao avançado");
  assert.equal(r.wanted, true); assert.equal(r.from, "intermediário"); assert.equal(r.to, "avançado");
  assert.equal(r.frequency, undefined); // "intermediário" must not read as "diário"
  assert.equal(parseSeriesRequest("quero aulas toda semana").frequency, "weekly");
  assert.equal(parseSeriesRequest("agende 8 aulas de inglês todo dia").frequency, "daily");
  assert.equal(parseSeriesRequest("o que é aprendizado de máquina?").wanted, false);
  assert.equal(parseSeriesRequest("me explique o nível intermediário").wanted, false);
});

test("trilha de aulas: dates, rising level and limits", () => {
  const now = Date.parse("2026-12-08T23:00:00Z");
  const s = buildSeries({ topic: "Inteligência artificial", from: "intermediário", to: "avançado", count: 4, startIso: "2026-12-10T22:00:00Z", frequency: "twice-weekly", nowMs: now });
  assert.deepEqual(s.map(x => x.level), ["intermediário", "intermediário", "avançado", "avançado"]);
  assert.deepEqual(s.map(x => x.scheduledAt.slice(0, 10)), ["2026-12-10", "2026-12-13", "2026-12-17", "2026-12-20"]);
  assert.ok(s.every(x => x.topic.length <= 120 && /Aula \d+\/4$/.test(x.topic)));
  assert.deepEqual([0, 1, 2, 3, 4, 5].map(i => levelAt(i, 6, "iniciante", "avançado")), ["iniciante", "iniciante", "intermediário", "intermediário", "avançado", "avançado"]);
  assert.throws(() => buildSeries({ topic: "x", from: "iniciante", to: "iniciante", count: 4, startIso: "2026-12-01T10:00:00Z", frequency: "weekly", nowMs: now }), /futuro/);
  assert.throws(() => buildSeries({ topic: "x", from: "iniciante", to: "iniciante", count: 12, startIso: "2027-11-30T10:00:00Z", frequency: "weekly", nowMs: now }), /um ano/);
  assert.equal(buildSeries({ topic: "x", from: "iniciante", to: "iniciante", count: 99, startIso: "2026-12-10T10:00:00Z", frequency: "daily", nowMs: now }).length, 12);
});

test("trilha: page wiring, reviews after the lesson, reminder before it", () => {
  const page = read("src/app/mika-professora/page.tsx");
  assert.match(page, /parseSeriesRequest\(message\)/);
  assert.match(page, /Criar trilha de aulas/);
  assert.match(read("src/app/api/mika/lessons/sessions/route.ts"), /future \? \{ error: null \} : await supabase\.rpc\("myryra_schedule_lesson_reviews"/);
  assert.match(read("src/app/api/mika/lessons/chat/route.ts"), /schedule on study failed/);
  assert.match(read("src/app/api/mika/lessons/chat/route.ts"), /não recuse/);
  assert.match(read("src/app/api/push/dispatch/route.ts"), /kind: "lesson", ref: l\.id/);
  assert.match(read("supabase/migrations/20261208230000_push_lesson_kind.sql"), /'cheer','lesson'\]/);
  assert.doesNotMatch(read("src/lib/journey/lesson-plan.ts"), /Pedir ao aluno/);
});

test("owner access: server-side e-mail allowlist, confirmed address only", () => {
  const src = read("src/lib/billing/owner-access.ts");
  assert.match(src, /process\.env\.MYRYRA_OWNER_EMAILS/);
  assert.match(src, /auth\.admin\.getUserById\(userId\)/);
  assert.match(src, /email_confirmed_at/);
  assert.match(read("src/lib/rate-limit.ts"), /if \(await hasUnlimitedAccess\(userId\)\) return \{ allowed: true/);
  assert.match(read("src/lib/billing/entitlements.ts"), /owner \? "premium"/);
});
