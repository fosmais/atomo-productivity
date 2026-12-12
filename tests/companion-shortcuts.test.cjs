const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const read = p => fs.readFileSync(path.join(__dirname, "..", p), "utf8");
const { COMPANION_RULES, COMPANION_SHORTCUTS, shortcutFor } = require("../src/lib/companion/persona.ts");

test("MIKA conhece as Rotinas e é honesta sobre Alexa", () => {
  assert.match(COMPANION_RULES, /Rotinas da MIKA/);
  assert.match(COMPANION_RULES, /criar um agente, automatizar/);
  assert.match(COMPANION_RULES, /não controla Alexa/);
});

test("atalho da resposta só vem da lista fixa", () => {
  assert.deepEqual(shortcutFor("rotinas"), { label: "Abrir Rotinas da MIKA", href: "/rotinas" });
  for (const bad of ["constructor", "__proto__", "https://x.com", null, 1]) assert.equal(shortcutFor(bad), null);
  for (const s of Object.values(COMPANION_SHORTCUTS)) assert.match(s.href, /^\/[a-z-]+(#[a-z-]+)?$/);
  assert.match(read("src/app/api/mika/companion/route.ts"), /open: replyRisk \? null : shortcutFor\(out\.open\)/);
});
