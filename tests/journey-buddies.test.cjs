const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const read = p => fs.readFileSync(path.join(__dirname, "..", p), "utf8");
const migration = read("supabase/migrations/20261206130000_journey_buddies.sql");
const owner = read("src/app/api/journeys/[journeyId]/buddies/route.ts");
const following = read("src/app/api/buddies/route.ts");
const invite = read("src/app/api/buddies/invite/[token]/route.ts");
const end = read("src/app/api/buddies/[id]/route.ts");
const auth = read("src/lib/supabase/route-auth.ts");
const page = read("src/app/dupla/[token]/invite-client.tsx");
const followingPanel = read("src/app/journey/journey-following-panel.tsx");
const trail = read("src/app/journey/journey-trail.tsx");
const safe = read("src/lib/auth/safe-return.ts");
const login = read("src/app/login/page.tsx");
const oauth = read("src/app/auth/oauth-callback/route.ts");

test("buddies table is owner-readable only and RPCs are closed to anon", () => {
  assert.match(migration, /enable row level security/i);
  assert.match(migration, /revoke all on public\.myryra_journey_buddies from anon, authenticated/i);
  for (const fn of ["create_buddy_invite", "preview_buddy_invite", "accept_buddy_invite", "end_buddy", "buddy_following"]) {
    assert.match(migration, new RegExp(`revoke execute on function public\\.myryra_${fn}\\([^)]*\\) from public, anon`, "i"), fn);
  }
  assert.match(migration, /set search_path to ''/);
});

test("partner sees verified counters only, never missions or answers", () => {
  assert.doesNotMatch(following, /from\("myryra_journey_(missions|learning_progress|assigned_exercises)"\)/);
  assert.match(following, /rpc\("myryra_buddy_following"\)/);
  assert.doesNotMatch(followingPanel, /answer|exercise|scheduled/i);
});

test("all buddy routes require a cookie session with MFA and no-store", () => {
  assert.match(auth, /MFA_REQUIRED/);
  assert.match(auth, /private, no-store/);
  for (const src of [owner, following, invite, end]) assert.match(src, /requireUser\(\)/);
});

test("creating and accepting invites respect the legal acceptance gate", () => {
  assert.match(owner, /LEGAL_ACCEPTANCE_REQUIRED/);
  assert.match(invite, /LEGAL_ACCEPTANCE_REQUIRED/);
});

test("owner list hides the token once the invite is accepted", () => {
  assert.match(owner, /invite_token: b\.accepted_at \? null : b\.invite_token/);
  assert.match(owner, /\.eq\("owner_id", auth\.user\.id\)/);
});

test("invite token format is validated before any database call", () => {
  assert.match(invite, /\^\[0-9a-f\]\{32\}\$/);
});

test("post-login return is allowlisted for buddy invites only", () => {
  assert.match(safe, /\^\\\/dupla\\\/\[0-9a-f\]\{32\}\$/);
  assert.match(login, /safeReturnPath\(requestedReturn\)/);
  assert.match(oauth, /safeReturnPath\(url\.searchParams\.get\("next"\)\)/);
  assert.match(page, /\/login\?next=/);
});

test("journey screen shows the buddy and following panels", () => {
  assert.match(trail, /<JourneyBuddyPanel key=/);
  assert.match(trail, /<JourneyFollowingPanel \/>/);
});
