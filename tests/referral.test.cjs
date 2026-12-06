const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const read = p => fs.readFileSync(p, "utf8");

test("referral rules live in MFA-guarded RPCs with anti-abuse limits", () => {
  const sql = read("supabase/migrations/20261206220000_referrals.sql");
  assert.match(sql, /check \(referred_id <> referrer_id\)/);
  assert.match(sql, /referred_id uuid primary key/);           // one referral per new user
  assert.match(sql, /interval '7 days' then return 'expired'/); // only new accounts
  assert.match(sql, /v_year_count >= 12/);                         // yearly cap
  assert.match(sql, /m\.status = 'completed'/);                    // qualifies after first mission
  assert.match(sql, /revoke all on public\.myryra_referrals from anon, authenticated/);
  assert.equal((sql.match(/myryra_mfa_satisfied\(\)/g) || []).length, 3);
});

test("invite code is captured on login and claimed after signup", () => {
  assert.match(read("src/app/login/page.tsx"), /localStorage\.setItem\("myryra_ref"/);
  assert.match(read("src/components/referral-claimer.tsx"), /\/api\/referral\/claim/);
  assert.match(read("src/app/hoje/page.tsx"), /<ReferralClaimer \/>/);
  assert.match(read("src/lib/auth/safe-return.ts"), /"\/convidar"/);
});
