const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const read = (f) => fs.readFileSync(f, "utf8");

test("Você: one clear next step, the rest folded into 'Mais da MIKA'", () => {
  const home = read("src/app/hoje/home-shelves.tsx");
  const top = home.slice(0, home.indexOf('<details id="mais"'));
  assert.match(top, /Seu próximo passo/);
  assert.match(top, /Qual é o seu sonho\?/);
  assert.match(top, /<Shelf title="Para hoje"/);
  // the round shortcuts carousel stays on the first screen, right after the next step
  assert.ok(top.indexOf("<ShortcutRow") > top.indexOf("Seu próximo passo") && top.indexOf("<ShortcutRow") < top.indexOf('<Shelf title="Para hoje"'));
  assert.match(home, /today\?\.nextMissions\[0\]/);
  assert.match(home, /nextMissions\.slice\(1\)/); // the focus mission is not repeated in the shelf
  const more = home.slice(home.indexOf('<details id="mais"'));
  for (const s of ["<TelegramConnect", 'id="avisos"', "{more}"]) assert.ok(more.includes(s), s);
  // Cofrinho is only behind its shortcut (#cofrinho), never duplicated inside "Mais da MIKA"
  assert.ok(!more.includes("<DreamPiggy"));
  assert.match(top, /\{piggyOpen && \(\n\s+<div className="relative">\n\s+<DreamPiggy \/>/);
  assert.match(home, /if \(id === "cofrinho"\) \{ setPiggyOpen\(true\)/);
  assert.match(home, /amanhã, sua semana, avisos/);
  assert.match(home, /closest\("details"\)/); // #avisos / #cofrinho links open the folded area
});

test("Você page: capture, Telegram and colors live inside the folded area", () => {
  const page = read("src/app/hoje/page.tsx");
  assert.match(page, /more=\{<>[\s\S]*<CaptureBar \/>[\s\S]*<ThemePicker compact \/>/);
});

test("tela enxuta: 5 atalhos à vista e nada perdido em 'Ver mais'", () => {
  const home = read("src/app/hoje/home-shelves.tsx");
  const list = (name) => { const s = home.slice(home.indexOf(`const ${name}: Shortcut[]`)); return [...s.slice(0, s.indexOf("];")).matchAll(/label: "([^"]+)"/g)].map(m => m[1]); };
  assert.deepEqual(list("SHORTCUTS"), ["Combinado", "Casa", "Sonhos", "Agenda", "Tarefas"]);
  assert.deepEqual(list("MORE_SHORTCUTS").sort(), ["Cofrinho", "Conta", "Convidar", "Ensina", "Ideias", "Juntos", "Meus gostos", "No celular", "Painel da vida", "Planos", "Resolve", "Retrospectiva", "Rotinas"]);
  assert.match(home, /aria-expanded=\{moreOpen\}/);
  assert.ok(home.indexOf("<CompanionEntry />") > home.indexOf('<details id="mais"'));
  const org = read("src/app/dashboard/organiza-home.tsx");
  assert.ok(!org.includes('label: "Foco"') && !org.includes('label: "Planejar"'));
});
