const { test } = require("node:test");
const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { resolve } = require("node:path");
const read = path => readFileSync(resolve(__dirname, "..", path), "utf8");
test("teacher distinguishes missing bearer from rejected mobile credentials", () => {
  const route = read("src/app/api/mika/lessons/sessions/route.ts");
  const auth = read("src/lib/supabase/mobile-auth.ts");
  assert.match(route, /COOKIE_SESSION_REQUIRED/);
  assert.match(route, /authenticateMobile\(request\)/);
  assert.match(auth, /BEARER_INVALID/);
  assert.match(auth, /BEARER_SESSION_INVALID/);
  assert.match(auth, /getUser\(token\)/);
  assert.match(auth, /getAuthenticatorAssuranceLevel\(token\)/);
});
test("concierge reports verification outage before missing identity", () => {
  const route = read("src/app/api/concierge/route.ts");
  const unavailable = route.indexOf("if (assuranceUnavailable)");
  const missing = route.indexOf("if (!user)");
  assert.ok(unavailable >= 0 && missing > unavailable);
  assert.match(route, /AUTH_VERIFICATION_UNAVAILABLE/);
  assert.match(route, /MFA_REQUIRED/);
});
