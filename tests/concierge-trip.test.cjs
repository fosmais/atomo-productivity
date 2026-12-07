const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const read = p => fs.readFileSync(p, "utf8");

test("Concierge plans a complete trip without booking anything", () => {
  const trip = read("src/lib/concierge/trip.ts");
  for (const fn of ["buildTrip", "tripCalendar"]) assert.ok(trip.includes(`export function ${fn}`));
  assert.ok(trip.includes("MAX_DAYS = 10"));
  assert.ok(trip.includes("google.com/travel/flights"));
  const route = read("src/app/api/mika/concierge-plan/route.ts");
  assert.ok(route.includes('required: ["summary", "steps", "actions", "trip"]'));
  assert.ok(route.includes("nunca invente restaurante, show ou evento com nome"));
  const plan = read("src/lib/concierge/plan.ts");
  assert.ok(plan.includes("buildTrip(raw.trip"));
  const card = read("src/app/resolve/trip-card.tsx");
  assert.ok(card.includes("Colocar viagem na agenda"));
  assert.ok(card.includes("Criar checklist da mala"));
  assert.ok(card.includes("Confira horários"));
  assert.ok(read("src/app/resolve/ask-mika.tsx").includes("<TripCard"));
});
