const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const read = p => fs.readFileSync(p, "utf8");

test("funnel returns only aggregates and is service-role only", () => {
  const sql = read("supabase/migrations/20261206210000_admin_funnel.sql");
  assert.match(sql, /revoke execute on function public\.myryra_admin_funnel\(integer\) from public, anon, authenticated/);
  assert.match(sql, /grant execute on function public\.myryra_admin_funnel\(integer\) to service_role/);
  assert.doesNotMatch(sql, /select[^;]*u\.email\s*,/i);
  const api = read("src/app/api/admin/funnel/route.ts");
  assert.match(api, /support_admins/);
  assert.match(api, /currentLevel !== "aal2"/);
});
