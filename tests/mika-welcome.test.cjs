const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const desk = fs.readFileSync(path.join(__dirname, "..", "src/components/mika-help-desk.tsx"), "utf8");

test("boas-vindas da MIKA: curta, calorosa e com o primeiro nome", () => {
  assert.ok(desk.includes('t("Oi, {name}! 💜 No que posso te ajudar hoje?", { name: firstName })'));
  assert.ok(desk.includes('t("Oi! 💜 No que posso te ajudar hoje?")'));
  assert.doesNotMatch(desk, /Peça o que precisar: um jantar/);
});
