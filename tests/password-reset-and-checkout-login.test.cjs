// 21/12: "Esqueci minha senha" failed silently when the robot check was not done, and
// "Assinar" sent signed-out people away only after they typed name and CPF.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const read = p => fs.readFileSync(require("node:path").join(__dirname, "..", p), "utf8");

test("password reset explains the robot check and points to it", () => {
  const s = read("src/app/login/page.tsx");
  assert.match(s, /marque a verificação \\"Não sou um robô\\" abaixo e toque de novo em \\"Esqueci minha senha\\"/);
  assert.match(s, /getElementById\("login-captcha"\)/);
  assert.match(s, /id="login-captcha"/);
  assert.match(s, /rate limit\|security purposes/);
});

test("checkout asks to sign in before collecting personal data", () => {
  const s = read("src/app/planos/pricing-cards.tsx");
  assert.match(s, /r\.status === 401 \|\| r\.status === 403\) setNeedsLogin\(true\)/);
  assert.match(s, /needsLogin \? \(/);
  assert.match(s, /href="\/login\?next=%2Fplanos"/);
  assert.doesNotMatch(s, /window\.location\.assign\("\/login\?next=%2Fplanos"\)/);
  assert.match(read("src/lib/auth/safe-return.ts"), /\/planos/);
});

test("planos: a tabela cabe no celular, com Free, Pro e Premium visíveis", () => {
  const s = read("src/app/planos/page.tsx");
  assert.doesNotMatch(s, /min-w-\[560px\]/);
  assert.match(s, /table-fixed/);
});
