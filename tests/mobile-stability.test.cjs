const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const read = p => fs.readFileSync(p, "utf8");

// Roteiro 5/7: estabilidade e experiência no celular.

test("páginas com o botão flutuante da MIKA reservam espaço no fim (botão em 6,5rem + altura)", () => {
  const files = [];
  const walk = d => { for (const f of fs.readdirSync(d)) { const p = path.join(d, f); if (fs.statSync(p).isDirectory()) walk(p); else if (p.endsWith(".tsx")) files.push(p); } };
  walk("src/app");
  const old = files.filter(f => read(f).includes("pb-[calc(7rem+env(safe-area-inset-bottom))]"));
  assert.deepEqual(old, []);
  assert.match(read("src/components/mika-help-desk.tsx"), /fixed bottom-\[calc\(6\.5rem\+env\(safe-area-inset-bottom\)\)\]/);
  assert.match(read("src/app/hoje/page.tsx"), /pb-\[calc\(11rem\+env\(safe-area-inset-bottom\)\)\]/);
});

test("títulos sem 'Semana N:' na Você (a trilha mostra a semana)", () => {
  const lib = read("src/lib/journey/step-title.ts");
  assert.match(lib, /replace\(\/\^\(Semana\|Mês\) \\d\+:\\s\*\/, ""\)/);
  const h = read("src/app/hoje/home-shelves.tsx");
  assert.match(h, /\{stepTitle\(focus\.title\)\}<\/h2>/);
  assert.match(h, /\{stepTitle\(m\.title\)\}<\/h3>/);
  assert.doesNotMatch(h, />\{focus\.title\}</);
});

test("'Seus primeiros passos' considera qualquer missão já concluída, não só as desta semana", () => {
  const h = read("src/app/hoje/home-shelves.tsx");
  assert.match(h, /const everDone = momentum \? momentum\.idle !== null : false;/);
  assert.match(h, /done: steps\.mission \|\| everDone, label: "Faça a primeira missão/);
});
