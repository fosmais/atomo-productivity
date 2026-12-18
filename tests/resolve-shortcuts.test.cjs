const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const read = (f) => fs.readFileSync(f, "utf8");

test("atalhos Viagem, Decidir e Passagem abrem a ferramenta certa no Resolve", () => {
  const home = read("src/app/hoje/home-shelves.tsx");
  assert.match(home, /label: "Viagem", href: "\/resolve\?q=Planejar%20uma%20viagem%20para%20#ask-mika-title"/);
  assert.match(home, /label: "Decidir", href: "\/resolve#decide-title"/);
  assert.match(home, /label: "Passagem", href: "\/resolve#preco-title"/);
  for (const [f, id] of [["src/app/resolve/ask-mika.tsx", "ask-mika-title"], ["src/app/resolve/decide-card.tsx", "decide-title"], ["src/app/resolve/price-watch.tsx", "preco-title"]])
    assert.ok(read(f).includes(`id="${id}"`), f);
  const hub = read("src/app/resolve/resolve-hub.tsx");
  assert.match(hub, /d\.open = true/);            // opens the folded "Mais ferramentas"
  assert.match(hub, /scrollIntoView/);
  assert.match(hub, /tries\+\+ < 12/);           // waits for tools that load data first
  assert.match(hub, /addEventListener\("hashchange"/);
});

test("Resolve e Convidar usam a largura da página (sem coluna estreita desalinhada do cabeçalho)", () => {
  assert.doesNotMatch(read("src/app/resolve/resolve-hub.tsx"), /mx-auto max-w-3xl/);
  assert.doesNotMatch(read("src/app/convidar/page.tsx"), /max-w-3xl/);
  assert.match(read("src/app/convidar/invite-panel.tsx"), /lg:grid-cols-\[1\.4fr_1fr\]/);
});
