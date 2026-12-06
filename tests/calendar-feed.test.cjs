const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const read = p => fs.readFileSync(p, "utf8");

test("feed stores only a token hash and keeps it unreadable", () => {
  const sql = read("supabase/migrations/20261206190000_calendar_feed.sql");
  assert.match(sql, /token_hash text not null unique check \(token_hash ~ '\^\[0-9a-f\]\{64\}\$'\)/);
  assert.match(sql, /grant select \(owner_id, created_at, last_accessed_at\)/);
  assert.match(sql, /myryra_mfa_satisfied\(\)/);
  const create = read("src/app/api/calendar/feed/route.ts");
  assert.match(create, /randomBytes\(32\)/);
  assert.match(create, /createHash\("sha256"\)/);
});

test("public feed validates token, serves text/calendar and only pending items", () => {
  const feed = read("src/app/api/calendar/feed/[token]/route.ts");
  assert.match(feed, /\^\[A-Za-z0-9_-\]\{43\}\$/);
  assert.match(feed, /text\/calendar/);
  assert.match(feed, /neq\("status", "completed"\)/);
  assert.match(feed, /X-Robots-Tag/);
  const ics = read("src/lib/calendar/ics.ts");
  assert.match(ics, /BEGIN:VCALENDAR/);
  assert.match(ics, /\\\\r\\\\n|\\r\\n/);
});

test("panel lives in journey tools with Outlook, Google and Apple instructions", () => {
  const trail = read("src/app/journey/journey-trail.tsx");
  assert.match(trail, /<CalendarFeedPanel \/>/);
  const panel = read("src/app/journey/calendar-feed-panel.tsx");
  for (const s of ["Outlook", "Google Agenda", "iPhone/Mac", "Desativar link"]) assert.match(panel, new RegExp(s.replace("/", "\\/")));
});
