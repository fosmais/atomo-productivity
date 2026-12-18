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
  // do-it-yourself tools are one tap away (no folded "Prefere fazer você mesmo?" anymore)
  for (const t of ['"comer"', '"hotel"', '"ir"']) assert.ok(hub.includes(`tool === ${t}`), t);
  assert.match(read("src/lib/concierge/places.ts"), /places\.location/);
});
