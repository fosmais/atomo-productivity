const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const read = p => fs.readFileSync(p, "utf8");

test("plan catalog defines journey and buddy limits per tier", () => {
  const plans = read("src/lib/billing/plans.ts");
  assert.match(plans, /activeJourneys: 1,\s*buddiesPerJourney: 1,/);
  assert.match(plans, /activeJourneys: 5,\s*buddiesPerJourney: 3,/);
  assert.match(plans, /activeJourneys: null/);
  assert.equal((plans.match(/"document_plan"/g) || []).length, 2, "document_plan only on pro and premium");
});

test("limits are enforced only behind the entitlements flag and fail closed", () => {
  const lib = read("src/lib/billing/plan-limits.ts");
  assert.match(lib, /BILLING_ENTITLEMENTS_ENABLED === "true"/);
  assert.match(lib, /getUserEntitlements/);
  assert.match(lib, /eq\("status", "active"\)/);
  assert.match(lib, /is\("ended_at", null\)/);
});

test("journey creation, reactivation, buddies and document plans check the plan", () => {
  const confirm = read("src/app/api/journeys/confirm/route.ts");
  assert.match(confirm, /checkActiveJourneyLimit\(supabase, user\.id\)/);
  assert.match(confirm, /confirmation_key/, "idempotent retries still succeed");
  assert.match(read("src/app/api/journeys/[journeyId]/route.ts"), /checkActiveJourneyLimit\(supabase, user\.id, journeyId\)/);
  assert.match(read("src/app/api/journeys/[journeyId]/buddies/route.ts"), /checkBuddyLimit\(/);
  assert.match(read("src/app/api/journeys/concurso/analyze/route.ts"), /checkDocumentPlanFeature\(/);
  assert.match(read("src/app/api/journeys/concurso/plan/route.ts"), /checkDocumentPlanFeature\(/);
});

test("plans page states that MYRYRA serves any goal", () => {
  const page = read("src/app/planos/page.tsx");
  assert.match(page, /qualquer meta/);
  assert.match(page, /Jornadas ativas ao mesmo tempo/);
  assert.doesNotMatch(page, /Modo Concurso: o edital vira/);
});
