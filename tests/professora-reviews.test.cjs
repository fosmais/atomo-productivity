const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const read = p => fs.readFileSync(p, "utf8");

test("professora asks one question and folds settings and history", () => {
  const page = read("src/app/mika-professora/page.tsx");
  assert.match(page, /O que você quer aprender hoje\?/);
  assert.doesNotMatch(page, /Como você deseja aprender\?/);
  assert.match(page, /Ajustar nível, duração ou agendar/);
  assert.match(page, /<summary className="cursor-pointer font-semibold">Minhas aulas/);
});

test("spaced repetition: scheduled on lesson creation, owner-only, via RPC", () => {
  const sql = read("supabase/migrations/20261206180000_lesson_reviews.sql");
  assert.match(sql, /enable row level security/);
  assert.match(sql, /owner_id = \(select auth\.uid\(\)\)/);
  assert.match(sql, /myryra_mfa_satisfied\(\)/);
  assert.match(sql, /\(1::smallint, 1\), \(2::smallint, 3\), \(3::smallint, 7\)/);
  assert.match(sql, /revoke all on public\.myryra_lesson_reviews from anon, authenticated/);
  assert.match(read("src/app/api/mika/lessons/sessions/route.ts"), /myryra_schedule_lesson_reviews/);
  assert.match(read("src/app/api/mika/lessons/reviews/complete/route.ts"), /myryra_complete_lesson_review/);
  assert.match(read("src/app/mika-professora/page.tsx"), /Revisões de hoje/);
});
