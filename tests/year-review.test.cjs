const test = require("node:test");
const assert = require("node:assert/strict");
const { computeYearReview } = require("../src/lib/journey/year-review.ts");

const base = { year: 2026, journeys: [], missions: [], learning: [], ledger: [], certificates: [], buddies: [], lessons: [] };

test("empty year yields an encouraging blank page", () => {
  const r = computeYearReview(base);
  assert.equal(r.isEmpty, true);
  assert.equal(r.persona.title, "Página em branco");
  assert.equal(r.bestMonth, null);
});

test("counts only this year, in São Paulo time, and verified ⊆ completed", () => {
  const r = computeYearReview({
    ...base,
    journeys: [{ id: "j1", title: "Concurso TRT", created_at: "2026-02-01T12:00:00Z" }, { id: "j0", title: "Antiga", created_at: "2025-05-01T12:00:00Z" }],
    missions: [
      { id: "m1", journey_id: "j1", status: "completed", completed_at: "2026-03-02T12:00:00Z" },
      { id: "m2", journey_id: "j1", status: "completed", completed_at: "2026-03-10T12:00:00Z" },
      { id: "m3", journey_id: "j1", status: "completed", completed_at: "2027-01-01T02:00:00Z" }, // 31/12 23:00 in São Paulo
      { id: "m4", journey_id: "j0", status: "completed", completed_at: "2025-12-31T12:00:00Z" },
      { id: "m5", journey_id: "j1", status: "pending", completed_at: null },
    ],
    learning: [
      { mission_id: "m1", assessment_passed: true, assessed_at: "2026-03-02T11:00:00Z" },
      { mission_id: "m5", assessment_passed: true, assessed_at: "2026-03-02T11:00:00Z" }, // not completed → not verified
    ],
    ledger: [{ amount: 10, created_at: "2026-03-02T12:00:00Z" }, { amount: 10, created_at: "2025-03-02T12:00:00Z" }],
    certificates: [{ issued_at: "2026-04-01T00:00:00Z", revoked_at: null }],
    buddies: [{ accepted_at: "2026-04-02T00:00:00Z" }, { accepted_at: null }],
    lessons: [{ created_at: "2026-05-01T00:00:00Z" }],
  });
  assert.equal(r.journeysStarted, 1);
  assert.equal(r.missionsCompleted, 3);
  assert.equal(r.missionsVerified, 1);
  assert.equal(r.myraEarned, 10);
  assert.equal(r.certificates, 1);
  assert.equal(r.buddies, 1);
  assert.equal(r.lessons, 1);
  assert.equal(r.bestMonth.label, "março");
  assert.equal(r.topJourney.title, "Concurso TRT");
});

test("longest streak counts consecutive weeks", () => {
  const days = ["2026-06-01", "2026-06-09", "2026-06-16", "2026-06-23", "2026-07-20"];
  const r = computeYearReview({ ...base, journeys: [{ id: "j", title: "T", created_at: "2026-01-01T12:00:00Z" }],
    missions: days.map((d, i) => ({ id: "m" + i, journey_id: "j", status: "completed", completed_at: d + "T15:00:00Z" })) });
  assert.equal(r.longestWeekStreak, 4);
  assert.equal(r.persona.title, "Constância de aço");
});

const fs = require("node:fs"); const path = require("node:path");
const read = p => fs.readFileSync(path.join(__dirname, "..", p), "utf8");

test("retrospectiva is owner-only, read-only and never uses admin access", () => {
  const data = read("src/lib/journey/year-review-data.ts");
  const api = read("src/app/api/retrospectiva/route.ts");
  const card = read("src/app/api/retrospectiva/card/route.tsx");
  assert.doesNotMatch(data, /createSupabaseAdmin|\.insert\(|\.update\(|\.delete\(|\.rpc\(/);
  for (const s of [api, card]) { assert.match(s, /requireUser\(\)/); assert.match(s, /noStore|no-store/); }
  assert.doesNotMatch(card, /topJourney|journey_title|display_name|email/); // share image: numbers + persona only
  assert.match(read("src/lib/auth/safe-return.ts"), /"\/retrospectiva"/);
});
