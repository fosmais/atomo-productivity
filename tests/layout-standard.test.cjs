const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const read = p => fs.readFileSync(p, "utf8");
test("every planet uses the same page width and header", () => {
  assert.match(read("src/components/planet-header.tsx"), /export const PAGE_WIDTH = "mx-auto w-full max-w-6xl"/);
  assert.match(read("src/components/universe-nav.tsx"), /PAGE_WIDTH/);
  assert.match(read("src/app/hoje/page.tsx"), /<HomeShelves/); // Você uses the compact "Amazon" header
  for (const f of ["src/app/hoje/page.tsx", "src/app/resolve/page.tsx", "src/app/journey/page.tsx", "src/app/mika-professora/page.tsx", "src/app/dashboard/vyra-workspace.tsx", "src/app/meus-gostos/page.tsx", "src/app/convidar/page.tsx"]) {
    const s = read(f);
    assert.match(s, /PAGE_WIDTH/, f);
    assert.doesNotMatch(s, /mx-auto max-w-(xl|2xl|3xl|7xl) space-y/, f);
  }
  for (const f of ["src/app/resolve/page.tsx", "src/app/mika-professora/page.tsx", "src/app/dashboard/organiza-tabs.tsx"]) assert.match(read(f), /<PlanetHeader/, f);
});
