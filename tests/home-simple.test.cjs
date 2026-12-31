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
  assert.deepEqual(list("MORE_SHORTCUTS").sort(), ["Conta", "Convidar", "Painel da vida", "Planos", "Rotinas"]);
  assert.match(home, /aria-expanded=\{moreOpen\}/);
  // o que saiu daqui continua na barra de baixo e em Organiza
  assert.match(read("src/lib/universe/planets.ts"), /\/mika-professora[\s\S]*\/resolve/);
  assert.match(read("src/app/dashboard/organiza-home.tsx"), /label: "No celular"/);
  assert.ok(home.indexOf("<CompanionEntry />") > home.indexOf('<details id="mais"'));
  const org = read("src/app/dashboard/organiza-home.tsx");
  assert.ok(!org.includes('label: "Foco"') && !org.includes('label: "Planejar"'));
});

test("áreas fora do menu continuam para quem já tem algo nelas", () => {
  const home = read("src/app/hoje/home-shelves.tsx"), page = read("src/app/hoje/page.tsx");
  assert.match(home, /\[\.\.\.MORE_SHORTCUTS, \.\.\.ownAreas\.map\(a => OWN_SHORTCUTS\[a\]\)\]/);
  for (const t of ["myryra_user_tastes", "myryra_dream_money", "myryra_ideas"]) assert.ok(page.includes(`has("${t}")`), t);
});

test("planos: só promete o que existe", () => {
  const page = read("src/app/planos/page.tsx"), cards = read("src/app/planos/pricing-cards.tsx");
  for (const gone of ["em breve)", "Insights avançados", "MIKA no WhatsApp", "certificado"]) assert.ok(!page.includes(gone), gone);
  assert.ok(!cards.includes("Mais escolhido") && cards.includes("Recomendado"));
  assert.match(read("src/lib/routines/templates.ts"), /SMART_LIMITS = \{ free: 1, pro: 5, premium: 10 \}/);
  assert.match(read("src/app/api/mika/routines/route.ts"), /ent\.planId !== "free" \? SMART_LIMITS/);
});
