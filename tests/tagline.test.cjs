const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const read = p => fs.readFileSync(p, "utf8");

test("tagline is 'Seu sonho, com data marcada.' everywhere the brand line appears", () => {
  for (const f of ["src/app/page.tsx", "src/app/layout.tsx", "src/app/manifest.ts", "src/app/login/myka-login-scene.tsx", "src/app/c/[token]/page.tsx", "src/lib/support/mika-knowledge.ts", "src/app/api/public/myka/route.ts"]) {
    assert.doesNotMatch(read(f), /Metas que viram agenda/, f);
  }
  assert.match(read("src/app/page.tsx"), /Seu sonho,<br \/>/);
  assert.match(read("src/app/layout.tsx"), /title: "MYRYRA \| Seu sonho, com data marcada\."/);
});
