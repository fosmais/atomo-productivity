const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");

// Você: the weather line, greeting and next step refresh when the app comes back to the screen.
test("Você relê clima/saudação/próximo passo ao voltar (10+ min) e a cada 30 min visível", () => {
  const h = fs.readFileSync("src/app/hoje/home-shelves.tsx", "utf8");
  assert.match(h, /const STALE_MS = 10 \* 60_000;/);
  assert.match(h, /document\.addEventListener\("visibilitychange", onVisible\);/);
  assert.match(h, /window\.setInterval\(\(\) => \{ if \(document\.visibilityState === "visible"\) refresh\(\); \}, 30 \* 60_000\)/);
  assert.match(h, /window\.clearInterval\(timer\);/);
  assert.match(h, /void get<Day>\("\/api\/mika\/concierge-day"\)/);
  // the forecast itself only covers what is still ahead (from the current hour; tomorrow from 20h)
  const r = fs.readFileSync("src/app/api/mika/concierge-day/route.ts", "utf8");
  assert.match(r, /hourSP >= 20 \? await forecast\(tastes\.city, tomorrow\.day, 7, "amanha"\) : await forecast\(tastes\.city, today\.day, hourSP, "hoje"\)/);
});
