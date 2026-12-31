const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const read = p => fs.readFileSync(path.join(__dirname, "..", p), "utf8");
const { isInAppBrowser } = require("../src/lib/auth/in-app-browser.ts");

test("detecta navegador dentro de apps (WhatsApp, Instagram, Facebook, WebView)", () => {
  assert.equal(isInAppBrowser("Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Instagram 350.0"), true);
  assert.equal(isInAppBrowser("Mozilla/5.0 (Linux; Android 14; wv) AppleWebKit/537.36 Chrome/120 Mobile Safari/537.36 WhatsApp/2.24"), true);
  assert.equal(isInAppBrowser("Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) [FBAN/FBIOS;FBAV/450.0]"), true);
  assert.equal(isInAppBrowser("Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1"), false);
  assert.equal(isInAppBrowser("Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36"), false);
});

test("Criar prévia funciona para metas com mais de 12 semanas (a MIKA escreve o plano; se falhar, plano automático)", () => {
  const planner = read("src/app/dashboard/mika-journey-planner.tsx");
  assert.doesNotMatch(planner, /weeks > 12/);
  assert.doesNotMatch(read("src/app/api/journeys/ai-preview/route.ts"), /weeks > 12/);
  assert.match(planner, /aiForThis \? "\/api\/journeys\/ai-preview" : "\/api\/journeys\/draft"/);
  assert.match(planner, /response\.status === 400\)/);
});
