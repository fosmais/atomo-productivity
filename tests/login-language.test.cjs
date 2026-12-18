const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");

test("login: idioma fica na linha do cabeçalho, sem sobrepor botões no celular", () => {
  const s = fs.readFileSync("src/app/login/page.tsx", "utf8");
  assert.doesNotMatch(s, /absolute right-3 top-3 z-20"><LanguageSwitch/);
  const header = s.slice(s.indexOf("<header"), s.indexOf("</header>"));
  assert.match(header, /<LanguageSwitch \/>/);
  assert.match(header, /hidden[^"]*sm:inline-flex[^"]*lg:hidden"><T>\{"Como funciona"\}/);
});
