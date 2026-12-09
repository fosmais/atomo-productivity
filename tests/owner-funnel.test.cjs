const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const read = p => fs.readFileSync(path.join(__dirname, "..", p), "utf8");
const { pct, mrrCents, sumWeeks, biggestDrop } = require("../src/lib/owner/funnel.ts");

test("funil: porcentagens, receita estimada e maior perda", () => {
  assert.equal(pct(1, 3), 33); assert.equal(pct(0, 0), null);
  assert.equal(mrrCents({ users: 0, active_7d: 0, paying_pro: 2, paying_premium: 1 }), 2 * 2990 + 4990);
  const s = sumWeeks([{ week: "2026-12-07", signups: 10, journey: 4, mission: 1, lesson: 2, d7_eligible: 6, d7: 3, paid: 1 }, { week: "2026-11-30", signups: 10, journey: 6, mission: 3, lesson: 1, d7_eligible: 10, d7: 2, paid: 0 }]);
  assert.deepEqual(s, { signups: 20, journey: 10, mission: 4, lesson: 3, d7_eligible: 16, d7: 5, paid: 1 });
  assert.deepEqual(biggestDrop(s), { step: "Volta no dia 7", lost: 69 });
});

test("funil: só contagens, só service_role, página só para o dono", () => {
  const sql = read("supabase/migrations/20261209100000_owner_funnel.sql");
  assert.match(sql, /revoke all on function public\.myryra_owner_funnel\(integer\) from public, anon, authenticated;/);
  assert.match(sql, /grant execute on function public\.myryra_owner_funnel\(integer\) to service_role;/);
  assert.doesNotMatch(sql.replace(/--.*$/gm, ""), /email|phone|full_name|raw_user_meta/i);
  const page = read("src/app/dono/page.tsx");
  assert.match(page, /if \(!\(await hasUnlimitedAccess\(user\.id\)\)\) notFound\(\);/);
  assert.match(page, /robots: \{ index: false/);
});
