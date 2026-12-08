const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const read = p => fs.readFileSync(path.join(__dirname, "..", p), "utf8");
const { DREAMS, dreamBySlug, monthlySaving, percentSaved } = require("../src/lib/dreams/catalog.ts");
const { parseCents } = require("../src/lib/money/parse-cents.ts");
const { safeReturnPath } = require("../src/lib/auth/safe-return.ts");

test("Sonhos do Brasil: catalog is consistent and safe to use in URLs", () => {
  const slugs = new Set();
  for (const d of DREAMS) {
    assert.match(d.slug, /^[a-z0-9-]{3,40}$/);
    assert.ok(!slugs.has(d.slug)); slugs.add(d.slug);
    assert.ok(d.label.length <= 100 && d.context.length <= 800, d.slug);
    assert.equal(d.missions.length, 4);
    assert.equal(safeReturnPath(`/journey?dream=${d.slug}`), `/journey?dream=${d.slug}`);
  }
  assert.equal(dreamBySlug("proprio-negocio").money, true);
  assert.equal(dreamBySlug("nao-existe"), null);
  // Money dreams never promise investment advice.
  for (const d of DREAMS) assert.doesNotMatch(d.context + d.pitch, /invista em|ações da|renda fixa/i);
});

test("dream return path stays an allowlist (no open redirect)", () => {
  assert.equal(safeReturnPath("/journey?dream=../../x"), null);
  assert.equal(safeReturnPath("/journey?dream=casa-propria&next=https://evil.example"), null);
  assert.equal(safeReturnPath("https://evil.example/journey?dream=casa-propria"), null);
});

test("cofrinho math: monthly saving and percent", () => {
  assert.equal(monthlySaving(1200000, 0, 12), 100000);
  assert.equal(monthlySaving(1000, 1500, 12), 0);
  assert.equal(monthlySaving(1000, 0, 0), 1000);
  assert.equal(percentSaved(10000, 2550), 25);
  assert.equal(percentSaved(10000, 20000), 100);
  assert.equal(percentSaved(0, 10), 0);
  assert.equal(parseCents("40.000"), 4000000);
  assert.equal(parseCents("150,50"), 15050);
  assert.equal(parseCents("abc"), null);
});

test("planner, chips, Você and landing pages are wired to the dreams", () => {
  const planner = read("src/app/dashboard/mika-journey-planner.tsx");
  assert.match(planner, /dreamBySlug\(url\.searchParams\.get\("dream"\)\)/);
  assert.match(planner, /setUseAI\(true\)/);
  assert.match(read("src/app/journey/goal-chips.tsx"), /DREAMS\.map/);
  assert.match(read("src/app/hoje/home-shelves.tsx"), /<DreamPiggy \/>/);
  const piggy = read("src/app/hoje/dream-piggy.tsx");
  assert.match(piggy, /myryra_finance_goals/);
  assert.match(piggy, /\.eq\("user_id", auth\.user\.id\)/);
  assert.match(piggy, /Math\.min\(goal\.target_cents/);
  const page = read("src/app/sonhos/[slug]/page.tsx");
  assert.match(page, /generateStaticParams/);
  assert.match(page, /next=\$\{encodeURIComponent\(`\/journey\?dream=/);
  assert.match(page, /não faz recomendação de investimento/);
});
