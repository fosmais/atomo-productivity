const test = require("node:test");
const assert = require("node:assert/strict");
const { analyzeJourneyPace } = require("../src/lib/journey/realistic-plan.ts");

const now = new Date("2026-12-06T15:00:00Z"); // 12:00 BRT
const daysAgo = d => new Date(now.getTime() - d * 86400000).toISOString();
const created = daysAgo(28);
const m = (done, d) => ({ status: done ? "completed" : "pending", completed_at: done ? daysAgo(d) : null });

test("done when nothing remains", () => {
  const r = analyzeJourneyPace([m(true, 3)], { now, journeyCreatedAt: created, targetDate: "2026-12-31" });
  assert.equal(r.status, "done");
});

test("on track: observed pace covers the deadline", () => {
  // 8 completed in 28 days = 2/week; 4 remaining in ~4 weeks = ~1/week
  const items = [...Array.from({ length: 8 }, (_, i) => m(true, i * 3 + 1)), ...Array.from({ length: 4 }, () => m(false))];
  const r = analyzeJourneyPace(items, { now, journeyCreatedAt: created, targetDate: "2027-01-02" });
  assert.equal(r.status, "on_track");
  assert.equal(r.observedPerWeek, 2);
  assert.equal(r.suggestedTargetDate, null);
});

test("unrealistic: suggests a later deadline with margin and explains why", () => {
  // 2 completed in 28 days = 0.5/week; 10 remaining in 2 weeks
  const items = [m(true, 2), m(true, 10), ...Array.from({ length: 10 }, () => m(false))];
  const r = analyzeJourneyPace(items, { now, journeyCreatedAt: created, targetDate: "2026-12-19" });
  assert.equal(r.status, "unrealistic");
  assert.equal(r.observedPerWeek, 0.5);
  assert.ok(r.requiredPerWeek > 4);
  assert.ok(r.suggestedTargetDate > "2027-03-01", r.suggestedTargetDate); // 10/0.5*7*1.15 = 161 days
  assert.match(r.explanation, /não fecha/);
});

test("tight: between 75% and 100% of the required pace", () => {
  // 7 done in 28 days = 1.75/week; 8 remaining in 4 weeks = 2/week
  const items = [...Array.from({ length: 7 }, (_, i) => m(true, i * 3 + 1)), ...Array.from({ length: 8 }, () => m(false))];
  const r = analyzeJourneyPace(items, { now, journeyCreatedAt: created, targetDate: "2027-01-02" });
  assert.equal(r.status, "tight");
  assert.ok(r.suggestedTargetDate);
});

test("insufficient data on new journeys: no invented suggestion", () => {
  const items = [m(true, 1), m(false), m(false)];
  const r = analyzeJourneyPace(items, { now, journeyCreatedAt: daysAgo(3), targetDate: "2026-12-31" });
  assert.equal(r.status, "insufficient_data");
  assert.equal(r.suggestedTargetDate, null);
  assert.equal(r.observedPerWeek, null);
});

test("overdue and no-deadline journeys get a suggestion, labeled by its basis", () => {
  const items = [m(false), m(false), m(false), m(false)];
  const overdue = analyzeJourneyPace(items, { now, journeyCreatedAt: created, targetDate: "2026-12-01" });
  assert.equal(overdue.status, "overdue");
  assert.equal(overdue.basis, "default");
  assert.ok(overdue.suggestedTargetDate > "2026-12-06");
  const none = analyzeJourneyPace(items, { now, journeyCreatedAt: created, targetDate: null });
  assert.equal(none.status, "no_deadline");
  assert.equal(none.suggestedTargetDate, "2026-12-23"); // 4/2*7*1.15 = 16.1 -> 17 days
});

test("deadline today counts as one day left, not overdue", () => {
  const r = analyzeJourneyPace([m(false)], { now, journeyCreatedAt: created, targetDate: "2026-12-06" });
  assert.notEqual(r.status, "overdue");
  assert.equal(r.daysLeft, 1);
});
