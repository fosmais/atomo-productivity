const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const route = fs.readFileSync(path.join(__dirname, "../src/app/api/journeys/[journeyId]/pace/route.ts"), "utf8");
const panel = fs.readFileSync(path.join(__dirname, "../src/app/journey/journey-pace-panel.tsx"), "utf8");
const trail = fs.readFileSync(path.join(__dirname, "../src/app/journey/journey-trail.tsx"), "utf8");

test("pace API is read-only, owner-scoped and MFA-gated", () => {
  assert.match(route, /export async function GET/);
  assert.doesNotMatch(route, /export async function (POST|PATCH|PUT|DELETE)/);
  assert.doesNotMatch(route, /\.insert\(|\.update\(|\.delete\(|\.rpc\(/);
  assert.match(route, /\.eq\("owner_id", user\.id\)/);
  assert.match(route, /MFA_REQUIRED/);
});

test("deadline changes only through the existing journey PATCH after an explicit click", () => {
  assert.match(panel, /method: "PATCH"/);
  assert.match(panel, /Usar prazo sugerido/);
  assert.doesNotMatch(panel, /useEffect\([^)]*PATCH/);
});

test("journey screen shows the realistic plan for active journeys", () => {
  assert.match(trail, /<JourneyPacePanel key=/);
});
