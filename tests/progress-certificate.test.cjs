const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const read = p => fs.readFileSync(path.join(__dirname, "..", p), "utf8");
const migration = read("supabase/migrations/20261206120000_progress_certificates.sql");
const route = read("src/app/api/journeys/[journeyId]/certificate/route.ts");
const page = read("src/app/c/[token]/page.tsx");
const panel = read("src/app/journey/journey-certificate-panel.tsx");

test("counts are computed by the database from passed assessments, never sent by the client", () => {
  assert.match(migration, /assessment_passed is true and lp\.assessed_at is not null/);
  assert.match(migration, /lp\.assessment_score >= p\.minimum_score/);
  assert.match(migration, /No verified progress yet/);
  assert.doesNotMatch(route, /verified_missions["']?\s*:/);
  assert.match(route, /p_display_name/);
  assert.match(route, /p_show_title: showTitle/);
});

test("public access is token-only and excludes owner identifiers", () => {
  assert.match(migration, /revoke all on public\.myryra_progress_certificates from anon, authenticated/);
  assert.match(migration, /grant execute on function public\.myryra_get_public_certificate\(text\) to anon/);
  const fn = migration.slice(migration.indexOf("function public.myryra_get_public_certificate"));
  assert.doesNotMatch(fn.slice(0, fn.indexOf("$function$;")), /owner_id,|journey_id,|public_token,/);
  assert.match(fn, /revoked_at is null/);
});

test("one active certificate per journey, reissue revokes the previous link", () => {
  assert.match(migration, /progress_certificate_one_active_per_journey/);
  assert.match(migration, /set revoked_at = v_issued/);
});

test("public page is not indexed, validates the token and renders inside Suspense", () => {
  assert.match(page, /robots: \{ index: false, follow: false \}/);
  assert.match(page, /\^\[0-9a-f\]\{32\}\$/);
  assert.match(page, /<Suspense/);
  assert.match(page, /persistSession: false/);
  assert.match(page, /await connection\(\);/);
});

test("issuing requires MFA and legal acceptance; owner can revoke", () => {
  assert.match(route, /MFA_REQUIRED/);
  assert.match(route, /LEGAL_ACCEPTANCE_REQUIRED/);
  assert.match(route, /myryra_revoke_progress_certificate/);
  assert.match(panel, /pode ser revogado a qualquer momento/);
});
