const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const read = p => fs.readFileSync(p, "utf8");

test("every response carries anti-clickjacking and baseline browser protections", () => {
  const cfg = read("next.config.ts");
  assert.match(cfg, /async headers\(\)/);
  assert.match(cfg, /source: "\/:path\*"/);
  assert.match(cfg, /frame-ancestors 'self'/);
  assert.match(cfg, /"X-Frame-Options", value: "SAMEORIGIN"/);
  assert.match(cfg, /"X-Content-Type-Options", value: "nosniff"/);
  assert.match(cfg, /"Referrer-Policy"/);
  assert.match(cfg, /microphone=\(self\), geolocation=\(self\)/); // voice notes and "near me" keep working
  assert.match(cfg, /poweredByHeader: false/);
});

test("finance worker secret is compared in constant time with a minimum length", () => {
  const src = read("src/app/api/internal/finance-notifications/route.ts");
  assert.match(src, /timingSafeEqual/);
  assert.match(src, /if \(!secret \|\| !header\) return false/);
  assert.doesNotMatch(src, /provided !== `Bearer/);
});

test("chat link codes cannot be brute-forced (per-sender cap)", () => {
  const core = read("src/lib/mika-chat/core.ts");
  assert.match(core, /LINK_TRIES_PER_SENDER = 12/);
  assert.doesNotMatch(core, /LINK_TRIES_GLOBAL/); // no channel-wide cap: one spammer must not block everyone's linking
  const guard = core.indexOf("Anti brute-force");
  const lookup = core.indexOf("from(ch.tables.codes).select");
  assert.ok(guard > 0 && guard < lookup, "throttle must run before the code lookup");
  assert.match(core, /\.is\("owner_id", null\)\.gte\("created_at", new Date\(Date\.now\(\) - 3_600_000\)/);
});
