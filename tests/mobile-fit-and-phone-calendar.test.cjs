const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const read = p => fs.readFileSync(p, "utf8");

test("pages never grow wider than the phone screen", () => {
  assert.ok(read("src/app/globals.css").includes("overflow-x: clip"));
  assert.ok(read("src/app/layout.tsx").includes('width: "device-width"'));
  const hoje = read("src/app/hoje/page.tsx");
  assert.ok(read("src/components/shelf.tsx").includes("overflow-x-auto"));
  assert.ok(!/"grid gap-\d+ (sm|md|lg|xl):grid-cols/.test(hoje));
});

test("MIKA appointments reach the phone calendar", () => {
  const feed = read("src/app/api/calendar/feed/[token]/route.ts");
  assert.ok(feed.includes('.from("events")'));
  assert.ok(feed.includes('.eq("user_id", ownerId)'));
  assert.ok(feed.includes('.is("deleted_at", null)'));
  assert.ok(read("src/lib/calendar/ics.ts").includes("LOCATION:"));
  assert.ok(read("src/lib/calendar/phone.ts").includes("calendar.google.com/calendar/render"));
  assert.ok(read("src/app/resolve/ask-mika.tsx").includes("<AddToPhone"));
  assert.ok(read("src/app/resolve/trip-card.tsx").includes("<AddToPhone"));
  assert.ok(read("src/app/dashboard/calendar-events.tsx").includes("<CalendarFeedPanel"));
});
