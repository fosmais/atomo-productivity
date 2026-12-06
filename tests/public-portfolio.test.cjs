const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const read = p => fs.readFileSync(path.join(__dirname, "..", p), "utf8");
const migration = read("supabase/migrations/20261206140000_public_portfolio.sql");
const api = read("src/app/api/portfolio/route.ts");
const page = read("src/app/p/[handle]/page.tsx");
const panel = read("src/app/journey/journey-portfolio-panel.tsx");

test("portfolio is opt-in, off by default, and lists only active certificates", () => {
  assert.match(migration, /enabled boolean not null default false/);
  assert.match(migration, /where p\.enabled/);
  assert.match(migration, /c\.revoked_at is null/);
  assert.match(migration, /revoke execute on function public\.myryra_save_public_profile\([^)]*\) from public, anon/);
  assert.match(migration, /set search_path to ''/);
});

test("public page renders per request, is not indexed and uses only the anon RPC", () => {
  assert.match(page, /await connection\(\)/);
  assert.match(page, /index: false/);
  assert.match(page, /rpc\("myryra_get_public_portfolio"/);
  assert.doesNotMatch(page, /SUPABASE_SECRET_KEY|createSupabaseAdmin/);
});

test("saving requires session, MFA and legal acceptance", () => {
  assert.match(api, /requireUser\(\)/);
  assert.match(api, /LEGAL_ACCEPTANCE_REQUIRED/);
  assert.match(api, /HANDLE_TAKEN/);
  assert.match(panel, /Tornar privado/);
});
