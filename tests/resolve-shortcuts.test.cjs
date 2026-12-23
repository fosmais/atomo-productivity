const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const read = (f) => fs.readFileSync(f, "utf8");

test("Resolve fica só na barra de baixo; dentro dele, botões para cada ferramenta", () => {
  const home = read("src/app/hoje/home-shelves.tsx");
  assert.doesNotMatch(home, /label: "Resolve"/);
  assert.match(read("src/lib/universe/planets.ts"), /"\/resolve"/);
  for (const gone of ['label: "Viagem"', 'label: "Decidir"', 'label: "Passagem"']) assert.ok(!home.includes(gone), gone);
  const hub = read("src/app/resolve/resolve-hub.tsx");
  for (const id of ["viagem", "decidir", "passagem", "comer", "hotel", "ir"]) assert.ok(hub.includes(`id: "${id}"`), id);
  assert.match(hub, /tool === "decidir" && <DecideCard \/>/);
  assert.match(hub, /tool === "passagem" && <PriceWatchCard \/>/);
  assert.match(hub, /const TRIP = "Planejar uma viagem para "/);
  assert.ok(!hub.includes("<details"));
});

test("links antigos (atalhos, Telegram, aviso de passagem) continuam abrindo a ferramenta", () => {
  const hub = read("src/app/resolve/resolve-hub.tsx");
  assert.match(hub, /"decide-title": "decidir", "preco-title": "passagem"/);
  assert.match(hub, /id === "ask-mika-title"/);
  assert.match(read("src/app/api/push/dispatch/route.ts"), /url: "\/resolve#preco-title"/);
});

test("Resolve e Convidar usam a largura da página", () => {
  assert.doesNotMatch(read("src/app/resolve/resolve-hub.tsx"), /mx-auto max-w-3xl/);
  assert.doesNotMatch(read("src/app/convidar/page.tsx"), /max-w-3xl/);
  assert.match(read("src/app/convidar/invite-panel.tsx"), /lg:grid-cols-\[1\.4fr_1fr\]/);
});
