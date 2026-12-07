const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const read = p => fs.readFileSync(p, "utf8");

test("account deletion requires confirmation, recent login, no active paid plan", () => {
  const api = read("src/app/api/me/delete-account/route.ts");
  assert.match(api, /requireUser\(\)/);
  assert.match(api, /confirm !== "EXCLUIR"/);
  assert.match(api, /RECENT_LOGIN_MS/);
  assert.match(api, /ACTIVE_SUBSCRIPTION/);
  assert.match(api, /auth\.admin\.deleteUser\(user\.id\)/);
  assert.match(read("src/app/excluir-conta/page.tsx"), /support@myryra\.com/);
  assert.match(read("src/lib/auth/safe-return.ts"), /"\/excluir-conta"/);
  assert.match(read("src/app/dashboard/page.tsx"), /href="\/excluir-conta"/);
});

test("android app shell: manifest, assetlinks, offline, purchases hidden in app", () => {
  const manifest = read("src/app/manifest.ts");
  assert.match(manifest, /purpose: "maskable"/);
  assert.match(manifest, /start_url: "\/hoje"/);
  for (const f of ["public/app-icon-192.png", "public/app-icon-512.png", "public/app-icon-maskable-512.png"]) assert.ok(fs.existsSync(f), f);
  const links = read("src/app/.well-known/assetlinks.json/route.ts");
  assert.match(links, /delegate_permission\/common\.handle_all_urls/);
  assert.match(links, /\(\[0-9A-F\]\{2\}:\)\{31\}/);
  const sw = read("public/sw.js");
  assert.match(sw, /event\.request\.mode !== "navigate"/);
  assert.doesNotMatch(sw, /caches\./);
  assert.match(read("src/app/api/billing/checkout/route.ts"), /isAndroidAppRequest\(request\)/);
  assert.match(read("src/app/planos/pricing-cards.tsx"), /checkoutEnabled && !inAndroidApp/);
  const twa = JSON.parse(read("apps/android-twa/twa-manifest.json"));
  assert.equal(twa.packageId, "com.myryra.app");
  assert.equal(twa.startUrl, "/hoje?app=android");
  assert.equal(twa.enableNotifications, true);
  assert.match(read(".gitignore"), /\*\.keystore/);
});
