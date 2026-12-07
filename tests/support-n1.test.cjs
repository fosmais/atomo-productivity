const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const read = p => fs.readFileSync(p, "utf8");

test("MIKA support N1: own account only, read-only facts, writes need confirmation", () => {
  const svc = read("src/lib/support/self-service.ts");
  assert.match(svc, /import "server-only"/);
  assert.match(svc, /eq\("user_id", userId\)/);
  assert.match(svc, /7 \* 86_400_000/);                       // CDC 7 days
  assert.match(svc, /ASAAS_INVOICE = \/\^https:\\\/\\\/\(www\\\.\)\?asaas\\\.com\\\/\//);
  assert.match(read("src/lib/billing/asaas.ts"), /payments\\\/pay_\[A-Za-z0-9_-\]\+\\\/pixQrCode/);
  const api = read("src/app/api/support/mika/route.ts");
  assert.match(api, /buildSelfService\(auth\.user\.id/);
  assert.match(api, /intent/);
  const ui = read("src/components/mika-help-desk.tsx");
  assert.match(ui, /Confirmar cancelamento da renovação/);
  assert.match(ui, /JSON\.stringify\(\{ confirm: true \}\)/);
  assert.match(ui, /Copiar Pix copia e cola/);
  assert.match(ui, /Pedir reembolso/);
});

test("tickets send confirmation + team alert without blocking", () => {
  const t = read("src/app/api/support/tickets/route.ts");
  assert.match(t, /Promise\.allSettled/);
  assert.match(t, /SUPPORT_ALERT_EMAIL \|\| "support@myryra\.com"/);
  assert.match(t, /Recebemos seu chamado/);
});

test("intent fallback recognizes common requests", () => {
  if (Number(process.versions.node.split(".")[0]) < 22) return;
  const src = read("src/lib/support/self-service.ts");
  const fn = src.slice(src.indexOf("export function detectIntent"));
  fs.writeFileSync("/tmp/intent.mts", fn);
  const { execFileSync } = require("node:child_process");
  const out = execFileSync(process.execPath, ["--experimental-strip-types", "--no-warnings", "-e",
    `import("/tmp/intent.mts").then(m => console.log(JSON.stringify(["Quero pagar com Pix","Quero meu reembolso","Como cancelo a assinatura?","Qual é o meu plano?","Não consigo concluir missão"].map(m.detectIntent))))`]).toString();
  assert.deepEqual(JSON.parse(out), ["pay", "refund", "cancel_renewal", "plan_status", null]);
});
