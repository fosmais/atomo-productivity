const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const read = p => fs.readFileSync(p, "utf8");

test("journey trail groups secondary tools and has a single progress bar", () => {
  const trail = read("src/app/journey/journey-trail.tsx");
  assert.match(trail, /<details id="journey-tools"/);
  assert.match(trail, /Ferramentas da jornada/);
  assert.equal((trail.match(/role="progressbar"/g) || []).length, 1, "one journey progress bar");
  assert.doesNotMatch(trail, /O mapa da sua jornada<\/h2>/);
  assert.ok(trail.indexOf('<details id="journey-tools"') > trail.indexOf("{loading ? <p"), "tools come after the mission map");
});

test("journey page keeps one primary action and moves Modo Concurso into creation", () => {
  const page = read("src/app/journey/page.tsx");
  assert.doesNotMatch(page, /📄 Modo Concurso<\/Link>/);
  assert.doesNotMatch(page, /Vou prestar concurso<\/Link>/);
  assert.match(page, /Vai prestar concurso\?/);
  assert.doesNotMatch(page, /<strong className="text-sm">Conquistas MYRA<\/strong>/);
  assert.doesNotMatch(page, /Jornadas compartilhadas estão em desenvolvimento/);
});
