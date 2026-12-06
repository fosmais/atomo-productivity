const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const read = p => fs.readFileSync(p, "utf8");

// Evaluate the pure helper by stripping its TypeScript annotations.
function loadDetector() {
  const src = read("src/lib/journey/life-happened.ts")
    .split("\n").filter(line => !line.startsWith("export type")).join("\n")
    .replace(/export function/, "function")
    .replace(/\((missions): LifeMission\[\], (nowMs): number\): LifeHappened/, "($1, $2)")
    .replace(/m => \{/g, "m => {")
    .replace(/\(max, m\)/, "(max, m)");
  return new Function(src + "\nreturn detectLifeHappened;")();
}

const DAY = 86400000, now = Date.parse("2026-12-06T12:00:00Z");

test("shows when 2+ missions are more than a day late", () => {
  const d = loadDetector();
  const r = d([{ status: "pending", due_at: new Date(now - 3 * DAY).toISOString() }, { status: "pending", due_at: new Date(now - 2 * DAY).toISOString() }], now);
  assert.equal(r.show, true); assert.equal(r.overdue, 2);
});

test("shows after 4+ days away since last completion", () => {
  const d = loadDetector();
  const r = d([{ status: "completed", completed_at: new Date(now - 5 * DAY).toISOString() }, { status: "pending" }], now);
  assert.equal(r.show, true); assert.equal(r.daysAway, 5);
});

test("stays quiet for on-track or finished journeys", () => {
  const d = loadDetector();
  assert.equal(d([{ status: "completed", completed_at: new Date(now - DAY).toISOString() }, { status: "pending", due_at: new Date(now + DAY).toISOString() }], now).show, false);
  assert.equal(d([{ status: "completed", completed_at: new Date(now - 30 * DAY).toISOString() }], now).show, false);
  assert.equal(d([], now).show, false);
});

test("trail offers guilt-free reorganization that keeps achievements", () => {
  const trail = read("src/app/journey/journey-trail.tsx");
  assert.match(trail, /A vida aconteceu\? Tudo bem\./);
  assert.match(trail, /sem apagar nada do que você já conquistou/);
  assert.match(trail, /id="journey-replan"/);
  assert.doesNotMatch(trail, /detectLifeHappened\(missions, Date\.now\(\)\)/, "no clock reads during render");
});
