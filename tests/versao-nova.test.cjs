const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const read = p => fs.readFileSync(p, "utf8");
const { mayReload, AWAY_MS } = require("../src/lib/update/when.ts");

test("a versão da página vem do servidor: o Next apaga data-dpl-id ao iniciar", () => {
  assert.match(read("node_modules/next/dist/shared/lib/deployment-id.js"), /removeAttribute\('data-dpl-id'\)/);
  const b = read("src/components/update-banner.tsx");
  assert.doesNotMatch(b, /dataset/);
  assert.match(b, /useState\(version\)/);
  assert.match(read("src/app/layout.tsx"), /<UpdateBanner version=\{process\.env\.VERCEL_DEPLOYMENT_ID \?\? ""\} \/>/);
});
test("só recarrega sozinho depois de um tempo fora e sem nada em andamento", () => {
  const ok = { outdated: true, awayMs: AWAY_MS, typing: false, busy: false };
  assert.equal(mayReload(ok), true);
  for (const x of [{ outdated: false }, { awayMs: AWAY_MS - 1 }, { typing: true }, { busy: true }]) assert.equal(mayReload({ ...ok, ...x }), false);
});
test("cartão que a página não conhece convida a atualizar, em vez de ficar vazio", () => {
  assert.match(read("src/components/mika-help-desk.tsx"), /includes\(handoff\.route\) \? <button type="button" onClick=\{\(\) => window\.location\.reload/);
});
