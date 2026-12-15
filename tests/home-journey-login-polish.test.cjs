const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const read = p => fs.readFileSync(path.join(__dirname, "..", p), "utf8");
const { friendlyJourneyError } = require("../src/lib/journey/friendly-error.ts");
const { HOME_PATH, safeReturnPath } = require("../src/lib/auth/safe-return.ts");

test("journey errors never repeat the same sentence twice", () => {
  const msg = friendlyJourneyError("Não foi possível atualizar a missão", "Não foi possível atualizar a missão.", 500);
  assert.equal((msg.match(/Não foi possível atualizar a missão/g) || []).length, 1);
  assert.match(msg, /Tente de novo/);
  assert.equal(friendlyJourneyError("Ctx", "Retome a jornada antes.", 409), "Ctx: Retome a jornada antes.");
  assert.equal(friendlyJourneyError("Ctx", "", 400), "Ctx. Tente novamente.");
});

test("Você (/hoje) is the default home after login, with an allowlisted return", () => {
  assert.equal(HOME_PATH, "/hoje");
  assert.equal(safeReturnPath("/dupla/" + "a".repeat(32)), "/dupla/" + "a".repeat(32));
  assert.equal(safeReturnPath("https://evil.example"), null);
  assert.equal(safeReturnPath("//evil.example"), null);
  assert.match(read("src/lib/supabase/proxy.ts"), /destination\.pathname = "\/hoje"/);
  assert.match(read("src/app/auth/oauth-callback/route.ts"), /\?\? HOME_PATH/);
  assert.match(read("src/app/login/page.tsx"), /useState\(HOME_PATH\)/);
});

test("journey home enforces the same legal gate as the dashboard", () => {
  const page = read("src/app/journey/page.tsx");
  assert.match(page, /hasCurrentLegalAcceptance\(user\.id\)\)\) redirect\("\/privacy\/accept"\)/);
  const accept = read("src/app/privacy/accept/page.tsx");
  assert.match(accept, /safeReturnPath\(/);
  assert.match(accept, /HOME_PATH/);
  assert.match(accept, /router\.replace\(continuePath\(\)\)/);
});

test("captcha shows a loading state instead of an empty box", () => {
  for (const f of ["src/app/login/hcaptcha-captcha.tsx", "src/app/login/turnstile-captcha.tsx"]) {
    const s = read(f);
    assert.match(s, /Carregando verificação de segurança/);
    assert.match(s, /setShown\(true\)/);
  }
});

test("mission errors appear as a dismissible toast", () => {
  const trail = read("src/app/journey/journey-trail.tsx");
  assert.match(trail, /aria-label=\{tx\("Fechar aviso"\)\}/);
  assert.match(trail, /friendlyJourneyError\(context, detail, response\.status\)/);
});

test("login follows common auth UX patterns", () => {
  const s = read("src/app/login/page.tsx");
  assert.match(s, /role="tablist"/);                 // clear Entrar / Criar conta switch
  assert.match(s, /aria-label=\{showPassword \? t\("Ocultar senha"\) : t\("Mostrar senha"\)\}/);
  assert.match(s, /autoComplete="email"/);
  assert.match(s, /autoComplete=\{isSignup \? "new-password" : "current-password"\}/);
  assert.match(s, /autoComplete="one-time-code"/);
  assert.match(s, /text-base/);                      // 16px inputs: no iOS zoom
  assert.match(s, /Termos de Uso/i);
  assert.match(s, /Esqueci minha senha/);
});

test("auth errors are shown in clear Portuguese, never raw English", () => {
  const { friendlyAuthError } = require("../src/lib/auth/auth-errors.ts");
  assert.match(friendlyAuthError("captcha protection: request disallowed (no captcha_token found)"), /Não sou um robô/);
  assert.equal(friendlyAuthError("Invalid login credentials"), "E-mail ou senha incorretos. Confira e tente de novo.");
  assert.match(friendlyAuthError("Email not confirmed"), /Confirme seu e-mail/);
  assert.match(friendlyAuthError("Some unexpected English error"), /Tente novamente/);
  assert.equal(friendlyAuthError("Conclua a verificação antirobô."), "Conclua a verificação antirobô.");
  const login = read("src/app/login/page.tsx");
  assert.doesNotMatch(login, /Feito no Brasil/);
  assert.match(login, /declara ter lido a/);
});

test("landing uses distinctive goal examples and no 'Feito no Brasil' badge", () => {
  const landing = read("src/app/page.tsx");
  assert.match(landing, /concurso público/);
  assert.match(landing, /abrir minha ONG/);
  assert.doesNotMatch(landing, /prova de inglês/);
  assert.doesNotMatch(landing, /Feit[ao] no Brasil/);
});

test("login links to 'como funciona' on mobile and desktop", () => {
  const login = read("src/app/login/page.tsx");
  const scene = read("src/app/login/myka-login-scene.tsx");
  assert.match(login, /href="\/#como-funciona"/);
  assert.doesNotMatch(login, /justify-between lg:hidden/);
  assert.match(scene, /Conheça como a MYRYRA funciona/);
});
