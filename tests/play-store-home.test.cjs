const test = require("node:test");
const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const read = p => readFileSync(p, "utf8");

test("home page links to the MYRYRA app on Google Play, never inside the app", () => {
  assert.match(read("src/app/page.tsx"), /<PlayStoreLink \/>/);
  const c = read("src/components/play-store-link.tsx");
  const id = JSON.parse(read("apps/mobile/app.json")).expo.android.package;
  assert.ok(c.includes(`https://play.google.com/store/apps/details?id=${id}`));
  assert.match(c, /if \(inApp\) return null/);
  assert.match(read("src/components/install-app-banner.tsx"), /p === "android" && window\.location\.pathname === "\/"/);
});
