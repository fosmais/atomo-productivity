const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const read = p => fs.readFileSync(p, "utf8");

// Roteiro 4/7: continuidade diária — os últimos 7 dias, o "passo de hoje dado" e o passo de amanhã.

// lastDays mirrors src/lib/engagement/momentum.ts (pure); keep both in sync.
const DAY = 86_400_000, SP = 3 * 3_600_000;
const spDate = ms => new Date(ms - SP).toISOString().slice(0, 10);
function lastDays(completedIso, nowMs, n = 7) {
  const days = new Set(completedIso.map(d => Date.parse(d)).filter(Number.isFinite).map(spDate));
  return Array.from({ length: n }, (_, i) => { const date = spDate(nowMs - (n - 1 - i) * DAY); return { date, done: days.has(date) }; });
}

test("lastDays: 7 dias em horário de São Paulo, hoje por último", () => {
  const now = Date.parse("2026-12-20T14:00:00Z"); // 11h em SP
  const days = lastDays(["2026-12-20T02:30:00Z" /* 19/12 23h30 SP */, "2026-12-20T13:00:00Z", "2026-12-14T15:00:00Z"], now);
  assert.equal(days.length, 7);
  assert.deepEqual(days.map(d => d.date), ["2026-12-14", "2026-12-15", "2026-12-16", "2026-12-17", "2026-12-18", "2026-12-19", "2026-12-20"]);
  assert.deepEqual(days.map(d => d.done), [true, false, false, false, false, true, true]);
  const src = read("src/lib/engagement/momentum.ts");
  assert.match(src, /export function lastDays\(completedIso: string\[\], nowMs: number, n = 7\)/);
  assert.match(src, /const date = spDate\(nowMs - \(n - 1 - i\) \* DAY\);/);
});

test("momentum devolve days e doneToday, só com missões concluídas de fato", () => {
  const r = read("src/app/api/mika/momentum/route.ts");
  assert.match(r, /lastDays\(\(missions \?\? \[\]\)\.filter\(m => m\.status === "completed" && m\.completed_at\)/);
  assert.match(r, /days, doneToday: days\[days\.length - 1\]\.done/);
});

test("Você: passo de hoje dado mostra o de amanhã; faixa dos 7 dias; um só fetch do momentum", () => {
  const h = read("src/app/hoje/home-shelves.tsx");
  assert.match(h, /momentum\?\.doneToday \? \(/);
  assert.match(h, /Passo de hoje dado ✅/);
  assert.match(h, /<DayStrip days=\{momentum\.days\} \/>/);
  assert.match(h, /<MomentumCard data=\{momentum\} \/>/);
  const c = read("src/app/hoje/momentum-card.tsx");
  assert.match(c, /if \(data !== undefined\) return;/);
});

test("mapa: a comemoração mostra o passo de amanhã", () => {
  assert.match(read("src/app/journey/journey-trail.tsx"), /const upNext = missions\.find\(m => m\.status !== "completed"\)/);
});
