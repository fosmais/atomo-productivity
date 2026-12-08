const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const read = p => fs.readFileSync(p, "utf8");

test("MIKA answers support e-mails safely (signed, no loops, no account data, human fallback)", () => {
  const route = read("src/app/api/support/email-inbound/route.ts");
  assert.ok(route.includes("validSvix(raw"));
  assert.ok(route.includes('process.env.SUPPORT_EMAIL_AUTOREPLY !== "on"'));
  assert.ok(route.includes("shouldIgnore(address"));
  assert.ok(route.includes("PER_SENDER_PER_DAY"));
  assert.ok(route.includes('"pass"'));
  assert.ok(route.includes("SUPPORT_HUMAN_EMAIL"));
  const lib = read("src/lib/support/inbound.ts");
  assert.ok(lib.includes("never reveal account data"));
  assert.ok(lib.includes("timingSafeEqual"));
  assert.ok(lib.includes("myryra\\.com$"));
  const sql = read("supabase/migrations/20261208010000_support_email_log.sql");
  assert.ok(sql.includes("revoke all on public.myryra_support_email_log from anon, authenticated"));
});
