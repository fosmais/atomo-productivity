const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const read = p => fs.readFileSync(p, "utf8");

test("6: Organiza opens with what needs attention", () => {
  assert.ok(read("src/app/dashboard/organiza-tabs.tsx").includes('activeModule === "home" && <OrganizaHome />'));
  assert.ok(read("src/app/dashboard/organiza-home.tsx").includes("<OrganizaShelves"));
  assert.ok(read("src/app/dashboard/organiza-shelves.tsx").includes("Precisa de atenção"));
});

test("7: new people see three first steps on Você", () => {
  const home = read("src/app/hoje/home-shelves.tsx");
  assert.ok(home.includes("Seus primeiros passos"));
  assert.ok(home.includes('push: s === "on"')); // done only when the server can reach the device
});

test("8: browser errors and failing APIs are reported without personal data", () => {
  const layer = read("src/components/growth-layer.tsx");
  assert.ok(layer.includes('report({ kind: "api"') && layer.includes("__myryraErrCount > 10"));
  const route = read("src/app/api/telemetry/client-error/route.ts");
  assert.ok(route.includes('"[client-error]"') && route.includes("sec-fetch-site"));
  const scrub = read("src/lib/telemetry/scrub.ts");
  assert.ok(scrub.includes("[email]") && scrub.includes("[token]"));
  assert.ok(read("src/app/error.tsx").includes('kind: "render"'));
  assert.ok(read("src/components/universe-nav.tsx").includes("<GrowthLayer />"));
});

test("9: the daily limit explains the paid plans, never inside the Android app", () => {
  const layer = read("src/components/growth-layer.tsx");
  assert.ok(layer.includes("res.status === 429 && retry > 120"));
  assert.ok(layer.includes("myryra_app=android") && layer.includes("limit.android || premium"));
});

test("10: a good moment suggests inviting a friend, at most every 3 days", () => {
  assert.ok(read("src/components/growth-layer.tsx").includes('seen("myryra_invite_nudge", 3)'));
  assert.ok(read("src/app/journey/journey-trail.tsx").includes('"myryra:celebrate", { detail: "mission" }'));
  assert.ok(read("src/app/resolve/trip-card.tsx").includes('"myryra:celebrate", { detail: "trip" }'));
});
