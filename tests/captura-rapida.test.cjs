const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const { parseDrafts } = require("../src/lib/capture/quick-drafts.ts");
const day = o => `2026-12-${22 + o}`;
const read = p => fs.readFileSync(p, "utf8");
test("chamado de 4/11: 11 linhas mostram qual ficou de fora", () => {
  const r = parseDrafts(Array.from({ length: 11 }, (_, i) => `Tarefa ${i + 1}`).join("\n"), day);
  assert.equal(r.drafts.length, 10);
  assert.deepEqual(r.skipped, [{ line: 11, text: "Tarefa 11", reason: "limit" }]);
});
test("nenhuma linha some em silêncio", () => {
  const r = parseDrafts(["- Pagar escola", "pagar escola", "x".repeat(201), "...", "", "2) Ligar; Comprar pão"].join("\n"), day);
  assert.deepEqual(r.drafts.map(d => d.title), ["Pagar escola", "Ligar", "Comprar pão"]);
  assert.deepEqual(r.skipped.map(s => [s.line, s.reason]), [[2, "repeated"], [3, "too_long"], [4, "no_text"]]);
});
test("data que não existe gera aviso; as válidas viram prazo", () => {
  const [a, b, c, d] = parseDrafts("Renovar 31/02/2027\nPagar 28/02/2027\nLigar amanhã\nSem data", day).drafts;
  assert.deepEqual([a.dueDate, a.badDate, a.title], [null, "31/02/2027", "Renovar 31/02/2027"]);
  assert.deepEqual([b.dueDate, b.title], ["2027-02-28", "Pagar"]);
  assert.deepEqual([c.dueDate, c.title], ["2026-12-23", "Ligar"]);
  assert.deepEqual([d.dueDate, d.badDate], [null, null]);
});
test("a tela avisa, o conflito sai em português e o atalho leva à duração", () => {
  const ui = read("src/app/dashboard/quick-capture.tsx");
  assert.match(ui, /ficaram de fora/); assert.match(ui, /não existe/);
  assert.match(read("src/lib/event-cloud.ts"), /23P01"\) throw new Error\("Esse horário já está reservado/);
  assert.match(read("src/app/dashboard/what-now.tsx"), /navigateTo\("vyra-scheduling"\)/);
  assert.doesNotMatch(read("src/app/dashboard/copilot-chat.tsx"), /\bMyka\b(?! ?[/.])/);
});
