const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const read = p => fs.readFileSync(p, "utf8");

test("dream creation is a 3-step game: one question per screen, taps instead of fields", () => {
  const p = read("src/app/dashboard/mika-journey-planner.tsx");
  assert.match(p, /const \[step, setStep\] = useState\(0\)/);
  for (const q of ["Qual é o seu sonho?", "Pra quando?", "Quantos dias por semana você consegue?", "Montar meu plano"]) assert.ok(p.includes(q), q);
  assert.match(p, /WHEN_CHIPS/);
  assert.match(p, /PACE_CHIPS/);
  assert.match(p, /Quer contar mais\? \(opcional\)/);   // context is optional and folded
});
