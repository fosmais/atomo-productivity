const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const read = p => fs.readFileSync(p, "utf8");
test("concierge result: carousel of places, choose → one decision panel, manual tools collapsed", () => {
  const ui = read("src/app/resolve/ask-mika.tsx");
  assert.match(ui, /snap-x/);
  assert.match(ui, /Sua escolha/);
  assert.match(ui, /📅 Agendar aqui/);
  assert.match(ui, /Convidar/);
  assert.doesNotMatch(ui, /plan\.steps\.map/);           // filler steps no longer shown
  const hub = read("src/app/resolve/resolve-hub.tsx");
  assert.match(hub, /<details/);
  assert.match(hub, /Prefere fazer você mesmo/);
  assert.match(read("src/lib/concierge/places.ts"), /places\.location/);
});
