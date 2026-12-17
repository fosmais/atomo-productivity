const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const read = p => fs.readFileSync(p, "utf8");

test("Telegram call to action on Você, nav shortcut, local QR code", () => {
  const home = read("src/app/hoje/page.tsx");
  assert.ok(home.indexOf("<CaptureBar />") < home.indexOf("<TelegramCta />"));
  const cta = read("src/components/telegram-cta.tsx");
  assert.match(cta, /Faça seus comandos da MIKA pelo Telegram/);
  assert.match(cta, /status\.linked/);                       // gone once connected
  assert.match(cta, /14 \* 86_400_000/);                      // "Agora não" hides it for 2 weeks
  assert.match(read("src/components/universe-nav.tsx"), /<TelegramNavLink \/>/);
  const qr = read("src/lib/qr.ts");
  assert.doesNotMatch(qr, /https?:\/\/(?!t\.me)/);           // no third-party QR service
  assert.match(read("src/components/qr-code.tsx"), /qrSvgPath\(value\)/);
});
