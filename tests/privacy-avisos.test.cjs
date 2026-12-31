const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { createHash } = require("node:crypto");
const ts = require("typescript");
const read = p => fs.readFileSync(path.join(__dirname, "..", p), "utf8");
function load(file) {
  const js = ts.transpileModule(read(`src/content/legal/${file}.ts`), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  const mod = { exports: {} };
  new Function("require", "module", "exports", js)(p => load(p.replace("./", "")), mod, mod.exports);
  return mod.exports;
}
const { privacy20261231: doc } = load("privacy-2026-12-31"), { privacy20261230: before } = load("privacy-2026-12-30"), { legalPlainText } = load("plain-text");
const lines = d => d.sections.flatMap(s => [...s.paragraphs, ...(s.bullets ?? [])]);

test("a página mostra a versão nova: avisos em dados, fornecedores e prazo", () => {
  assert.match(read("src/app/privacidade/page.tsx"), /doc=\{privacy20261231\}/);
  assert.equal(doc.version, "2026-12-31");
  const text = id => { const s = doc.sections.find(x => x.id === id); return (s.bullets ?? []).join("\n"); };
  for (const id of ["dados", "compartilhamento"]) assert.match(text(id), /Firebase/, id);
  assert.match(text("retencao"), /até você desligar os avisos na MYRYRA/);
});
test("só acrescenta: nada do que foi aceito em 30/12 saiu ou mudou", () => {
  const now = new Set(lines(doc));
  assert.deepEqual(lines(before).filter(l => !now.has(l)), []);
  assert.equal(lines(doc).length - lines(before).length, 5);
});
test("o registro de publicação guarda o código do texto exato da página", () => {
  assert.ok(read("database/legal/publish_privacy_2026-12-31.sql").includes(`'${createHash("sha256").update(legalPlainText(doc), "utf8").digest("hex")}'`));
});
