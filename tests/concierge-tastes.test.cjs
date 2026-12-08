const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const read = p => fs.readFileSync(p, "utf8");

test("tastes table is owner-only with MFA and size limit", () => {
  const sql = read("supabase/migrations/20261206200000_user_tastes.sql");
  assert.match(sql, /enable row level security/);
  assert.match(sql, /owner_id = \(select auth\.uid\(\)\) and public\.myryra_mfa_satisfied\(\)/);
  assert.match(sql, /pg_column_size\(tastes\) <= 8192/);
  assert.match(sql, /revoke all on public\.myryra_user_tastes from anon, authenticated/);
});

test("validation strips markup and never sends addresses to the model", () => {
  const schema = read("src/lib/tastes/schema.ts");
  assert.match(schema, /\[\\u0000-\\u001f<>\]/);
  const promptFn = schema.slice(schema.indexOf("export function tastesForPrompt"));
  assert.doesNotMatch(promptFn, /homeAddress|workAddress/);
  assert.match(read("src/app/api/concierge/route.ts"), /userTastes,/);
});

test("one-tap actions open partner apps pre-filled, never book or pay", () => {
  const qa = read("src/components/quick-trip-actions.tsx");
  assert.match(qa, /m\.uber\.com\/ul\/\?action=setPickup/);
  assert.match(qa, /google\.com\/maps\/dir/);
  assert.match(qa, /wa\.me\/\?text=/);
  assert.doesNotMatch(qa, /fetch\("\/api\/(billing|payments)/);
  assert.match(read("src/app/dashboard/calendar-events.tsx"), /<QuickTripActions title=\{event\.title\} location=\{event\.location\} \/>/);
  // Meus gostos lives in Resolve (Concierge) and in the Você shortcuts, not in Planeja.
  assert.match(read("src/app/resolve/resolve-hub.tsx"), /href="\/meus-gostos"/);
  assert.match(read("src/app/hoje/home-shelves.tsx"), /href: "\/meus-gostos"/);
  assert.doesNotMatch(read("src/app/journey/page.tsx"), /MIKA Professora/);
});
