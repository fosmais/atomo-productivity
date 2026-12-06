const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const read = p => fs.readFileSync(p, "utf8");

test("five places: Você at the center and four planets", () => {
  const planets = read("src/lib/universe/planets.ts");
  for (const [label, href] of [["Você", "/hoje"], ["Planeja", "/journey"], ["Ensina", "/mika-professora"], ["Organiza", "/dashboard#vyra-tasks"], ["Resolve", "/resolve"]])
    assert.match(planets, new RegExp(`label: "${label}".*href: "${href.replace(/[/#]/g, "\\$&")}"`));
});

test("every planet page uses the same universe navigation", () => {
  assert.match(read("src/app/hoje/page.tsx"), /<UniverseNav active="voce" \/>/);
  assert.match(read("src/app/journey/page.tsx"), /<UniverseNav active="planeja" \/>/);
  assert.match(read("src/app/mika-professora/page.tsx"), /<UniverseNav active="ensina" \/>/);
  assert.match(read("src/app/concurso/concurso-wizard.tsx"), /<UniverseNav active="ensina" \/>/);
  assert.match(read("src/app/resolve/page.tsx"), /<UniverseNav active="resolve" \/>/);
  assert.match(read("src/app/meus-gostos/page.tsx"), /<UniverseNav active="resolve" \/>/);
  const ws = read("src/app/dashboard/vyra-workspace.tsx");
  assert.match(ws, /<UniverseNav active="organiza" \/>/);
  assert.match(ws, /<OrganizaTabs \/>/);
  assert.doesNotMatch(ws, /<VyraNavigation\s/);
});

test("Resolve prepares, the user confirms", () => {
  const hub = read("src/app/resolve/resolve-hub.tsx");
  assert.match(hub, /Nada é reservado ou pago automaticamente/);
  assert.match(hub, /booking\.com\/searchresults/);
  assert.match(read("src/components/mika-help-desk.tsx"), /"✦ MIKA"/);
});
