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

test("phones: the Telegram link is a real button to tap (window.open after a fetch gets blocked)", () => {
  for (const f of ["src/components/telegram-cta.tsx", "src/components/telegram-connect.tsx"]) {
    assert.match(read(f), /<a href=\{link\} target="_blank"[^>]*>✈️ \{t\("Abrir a MIKA no Telegram"\)\}<\/a>/, f);
  }
  const setup = read("src/app/api/telegram/setup/route.ts");
  assert.match(setup, /export async function GET\(\)/);
  assert.ok(setup.indexOf("hasUnlimitedAccess", setup.indexOf("export async function GET")) > 0);
  assert.doesNotMatch(read("src/lib/telegram/bot.ts").split("export async function webhookStatus")[1], /TELEGRAM_BOT_TOKEN|token\(\)\s*[,}]/);
});
