const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const sql = fs.readFileSync(path.join(__dirname, "../supabase/migrations/20261206150000_rpc_mfa_guard.sql"), "utf8");

test("every personal SECURITY DEFINER RPC checks the MFA guard", () => {
  for (const fn of ["issue_progress_certificate", "revoke_progress_certificate", "create_buddy_invite", "accept_buddy_invite", "end_buddy", "save_public_profile", "preview_buddy_invite", "buddy_following"]) {
    const body = sql.split(`create or replace function public.myryra_${fn}(`)[1]?.split("$function$;")[0] ?? "";
    assert.match(body, /myryra_mfa_satisfied\(\)/, fn);
  }
});

test("public readers stay open and the guard is closed to anon", () => {
  assert.doesNotMatch(sql, /myryra_get_public_certificate|myryra_get_public_portfolio/);
  assert.match(sql, /revoke execute on function public\.myryra_mfa_satisfied\(\) from public, anon/);
  assert.match(sql, /f\.status = 'verified'/);
});
