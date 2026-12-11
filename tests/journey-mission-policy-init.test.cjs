const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const route = fs.readFileSync(
  path.join(__dirname, "../src/app/api/journeys/[journeyId]/missions/[missionId]/route.ts"),
  "utf8",
);

test("missions without policy get one server-side before completion", () => {
  assert.match(route, /if \(!policy\) \{/);
  assert.match(route, /createSupabaseAdmin\(\)\.rpc\("myryra_initialize_mission_policy"/);
  assert.match(route, /p_requires_assessment: requiresAssessment/);
});

test("policy initialization happens before the assessment gate and the update", () => {
  const init = route.indexOf('rpc("myryra_initialize_mission_policy"');
  const gate = route.indexOf("if (requiresAssessment) {");
  const update = route.indexOf('.from("myryra_journey_missions")\n    .update(');
  assert.ok(init > 0 && gate > init, "initialization must precede the learning gate");
  assert.ok(update === -1 || update > init, "initialization must precede the mission update");
});

test("initialization failures fail closed with a dedicated code", () => {
  assert.match(route, /MISSION_POLICY_INIT_FAILED/);
  assert.match(route, /initError\.code === "23514" \? 409 : 503/);
});
