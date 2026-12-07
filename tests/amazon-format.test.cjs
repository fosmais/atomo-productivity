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
  assert.ok(read("src/app/resolve/resolve-hub.tsx").includes('<PlanetTabs label="Seções do Resolve"'));
});
