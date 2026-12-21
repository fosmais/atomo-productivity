// Android app v3 (the site inside the app): the site hides Google sign-in there and explains notices.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const read = p => fs.readFileSync(require("node:path").join(__dirname, "..", p), "utf8");

test("site recognises the app by user agent or marker", () => {
  const s = read("src/lib/android-app.ts");
  assert.match(s, /export function isNativeAndroidShell/);
  assert.match(s, /MyryraApp\\\/Android/);
  assert.match(read("apps/mobile/src/lib/site-shell.ts"), /APP_USER_AGENT_TAG = "MyryraApp\/Android"/);
});

test("login hides Google inside the app", () => {
  assert.match(read("src/app/login/page.tsx"), /googleEnabled && !nativeApp &&/);
});

test("notices explain Telegram inside the app", () => {
  assert.match(read("src/components/push-toggle.tsx"), /isNativeAndroidShell\(\) \? "No app Android/);
});

test("purchase stays blocked in the app (cookie set by the app before the site loads)", () => {
  assert.match(read("src/app/api/billing/checkout/route.ts"), /isAndroidAppRequest\(request\)\) return refuse\(403/);
  assert.match(read("apps/mobile/src/lib/site-shell.ts"), /myryra_app=android/);
});
