const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const read = p => fs.readFileSync(p, "utf8");

// Roteiro 2/7: o sonho é perguntado no cadastro e a conta já nasce com o plano.

test("cadastro curto (21/12): a pergunta do sonho fica na tela Você; sonho vindo de página de sonho aparece em uma linha", () => {
  const login = read("src/app/login/page.tsx");
  assert.doesNotMatch(login, /<fieldset/);
  assert.match(login, /isSignup && dreamChoice && \(\(\) =>/);
  assert.match(login, /"Trocar depois"/);
  const home = read("src/app/hoje/home-shelves.tsx");
  assert.match(home, /"Qual é o seu sonho\?"/);
  assert.match(home, /DREAMS\.map\(d =>/);
});

test("o sonho viaja com a conta (metadata) e, no Google, pelo next permitido ou localStorage", () => {
  const login = read("src/app/login/page.tsx");
  assert.match(login, /data: \{ first_dream: firstDream \}/);
  assert.match(login, /localStorage\.setItem\(FIRST_DREAM_KEY, firstDream\)/);
  assert.match(login, /if \(next === HOME_PATH && href && safeReturnPath\(href\)\) next = href;/);
  assert.match(login, /router\.replace\(firstDreamHref\(firstDream\) \?\? HOME_PATH\)/);
  // landing pages /sonhos/<slug> chegam com o sonho já marcado
  assert.match(login, /dreamFromReturnPath\(safe\)/);
});

test("confirmar o e-mail de conta nova abre o planejador com o sonho; contas com jornada seguem para Você", () => {
  const confirm = read("src/app/auth/confirm/route.ts");
  assert.match(confirm, /type === "signup" \|\| type === "email" \? firstDreamHref\(data\.user\?\.user_metadata\?\.first_dream\)/);
  assert.match(confirm, /from\("myryra_journeys"\)[\s\S]*\(count \?\? 0\) === 0\) response\.headers\.set\("Location"/);
});

test("Você mostra o sonho do cadastro com um botão para montar o plano", () => {
  const page = read("src/app/hoje/page.tsx");
  assert.match(page, /user\.user_metadata\?\.first_dream/);
  assert.match(page, /firstDream=\{firstDream\}/);
  const home = read("src/app/hoje/home-shelves.tsx");
  assert.match(home, /describeFirstDream\(firstDream \?\? storedDream\)/);
  assert.match(home, /Montar meu plano agora/);
  assert.match(home, /Escolher outro sonho/);
});

test("helpers: limpeza, limite, slug do catálogo e texto livre seguro na URL", () => {
  const lib = read("src/lib/dreams/first-dream.ts");
  assert.match(lib, /FIRST_DREAM_MAX = 120/);
  assert.match(lib, /clean\.length >= 3/);
  assert.match(lib, /`\/journey\?dream=\$\{dream\.slug\}`/);
  assert.match(lib, /`\/journey\?goal=\$\{encodeURIComponent\(clean\)\}#journey-create`/);
  // the catalog link is the one already allowlisted for post-login returns
  const safe = read("src/lib/auth/safe-return.ts");
  assert.match(safe, /dreamStart = \/\^\\\/journey\\\?dream=\[a-z0-9-\]\{3,40\}\$\//);
});
