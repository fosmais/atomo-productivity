const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const read = (f) => fs.readFileSync(f, "utf8");

test("sugestão de instalar o app aparece em toda visita pelo celular até instalar", () => {
  const c = read("src/components/install-app-banner.tsx");
  assert.match(read("src/app/layout.tsx"), /<InstallAppBanner \/>/);
  assert.match(c, /beforeinstallprompt/);                 // Android: botão Instalar abre o pedido do Chrome
  assert.match(c, /e\.preventDefault\(\)/);                // guarda o pedido para mostrar quando a pessoa quiser
  assert.match(c, /sessionStorage\.setItem\(SESSION_KEY/); // "Agora não" vale só para esta visita
  assert.doesNotMatch(c, /localStorage/);                  // nunca some de vez enquanto não instalar
  assert.match(c, /display-mode: standalone/);             // já instalado: não mostra
  assert.match(c, /myryra_app=android/);                   // app Android: não mostra
  assert.match(c, /getInstalledRelatedApps/);
  assert.match(c, /Adicionar à Tela de Início/);           // iPhone: instrução do Safari
  assert.match(read("src/app/manifest.ts"), /related_applications: \[\{ platform: "webapp"/);
});

test("phonePlatform reconhece Android e iPhone e ignora computador", () => {
  const ts = require("typescript");
  const src = read("src/components/install-app-banner.tsx").replace(/^"use client";/, "").replace(/import[^;]+;\n/g, "");
  const m = { exports: {} };
  new Function("module", "exports", "require", ts.transpileModule(src, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, jsx: ts.JsxEmit.React } }).outputText)(m, m.exports, () => ({}));
  assert.equal(m.exports.phonePlatform("Mozilla/5.0 (Linux; Android 14; SM-S918B)"), "android");
  assert.equal(m.exports.phonePlatform("Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)"), "ios");
  assert.equal(m.exports.phonePlatform("Mozilla/5.0 (Windows NT 10.0; Win64; x64)"), null);
});
