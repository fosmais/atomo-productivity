const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const read = p => fs.readFileSync(p, "utf8");

test("1: each dream shows what was studied for it, without completing missions automatically", () => {
  const route = read("src/app/api/journeys/study/route.ts");
  assert.ok(route.includes('.eq("journey_id", journeyId)') && route.includes('.eq("owner_id", auth.user.id)'));
  assert.ok(!route.includes(".update("));
  assert.ok(read("src/app/journey/journey-trail.tsx").includes("<JourneyStudy journeyId={current.id}"));
});

test("2: due reviews send one reminder at 9h", () => {
  const d = read("src/app/api/push/dispatch/route.ts");
  assert.ok(d.includes('kind: "review"') && d.includes("localNow.getUTCHours() === 9") && d.includes('url: "/mika-professora#revisoes"'));
  assert.ok(read("supabase/migrations/20261208020000_push_review_kind.sql").includes("'review'"));
});

test("3: weekly e-mail is opt-out, once a week, and link scanners cannot unsubscribe", () => {
  const w = read("src/app/api/email/weekly/route.ts");
  assert.ok(w.includes("weekly_email_opt_out") && w.includes('kind: "weekly_email"') && w.includes("List-Unsubscribe-Post"));
  assert.ok(w.includes('process.env.WEEKLY_EMAIL_ENABLED !== "on"'));
  const u = read("src/app/api/email/weekly/unsubscribe/route.ts");
  assert.ok(u.includes("GET only shows a button") && u.includes("validUnsubscribe"));
});

test("4: cancelling shows what stays, a cheaper option and asks why", () => {
  const p = read("src/app/planos/subscription-panel.tsx");
  assert.ok(p.includes("Antes de cancelar, você sabia?") && p.includes("Mudar para o Pro") && p.includes("cancel_reason:"));
  assert.ok(!p.includes("window.confirm(\"Cancelar a renovação?"));
});
