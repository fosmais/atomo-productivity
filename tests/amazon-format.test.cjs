const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const read = p => fs.readFileSync(p, "utf8");

test("Você uses shortcuts and sideways shelves instead of one long column", () => {
  const home = read("src/app/hoje/home-shelves.tsx");
  for (const s of ["<ShortcutRow", "<Shelf title=\"Para hoje\"", "<Shelf title=\"Próximos compromissos\"", "myryra:open-mika"]) assert.ok(home.includes(s), s);
  assert.ok(read("src/components/mika-help-desk.tsx").includes('addEventListener("myryra:open-mika"'));
});

test("Planeja, Ensina and Resolve show one section at a time, like Organiza", () => {
  assert.ok(read("src/components/planet-tabs.tsx").includes("anchors"));
  assert.ok(read("src/app/journey/page.tsx").includes('<PlanetTabs label="Seções do Planeja"'));
  assert.ok(read("src/app/mika-professora/page.tsx").includes('<PlanetTabs label="Seções do Ensina" tabs={tabs} mobileOnly>'));
  // Resolve: a single "Peça à MIKA" and a row of tool buttons right below it (nothing hidden in folds).
  const hub = read("src/app/resolve/resolve-hub.tsx");
  assert.ok(hub.indexOf("<AskMika") < hub.indexOf('aria-label={tx("Ferramentas do Resolve")}'));
  assert.ok(!hub.includes("Mais ferramentas"));
  assert.ok(!hub.includes("PlanetTabs"));
});

test("shelves always open at the first card; Organiza opens on Início with shortcuts", () => {
  const shelf = read("src/components/shelf.tsx");
  assert.ok(shelf.includes("snap-proximity") && shelf.includes("el.scrollLeft = 0"));
  assert.ok(read("src/app/dashboard/organiza-home.tsx").includes('aria-label="Atalhos do Organiza"'));
  assert.ok(read("src/app/dashboard/task-planning-cards.tsx").includes("myryra:planner-view"));
  assert.ok(!read("src/app/dashboard/page.tsx").includes("<VyraHome />"));
});

test("Você shortcut 'No celular' replaces Privacidade and opens the phone calendar link", () => {
  const home = read("src/app/hoje/home-shelves.tsx");
  assert.ok(home.includes('{ label: "No celular", href: "/dashboard#calendar-feed"'));
  assert.ok(!home.includes('label: "Privacidade"'));
  assert.ok(read("src/app/dashboard/vyra-workspace.tsx").includes('requested === "calendar-feed"'));
});
