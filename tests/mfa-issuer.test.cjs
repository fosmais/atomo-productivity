const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
test("authenticator apps show MYRYRA as issuer", () => {
  assert.match(fs.readFileSync("src/app/dashboard/mfa-settings.tsx", "utf8"), /issuer: "MYRYRA"/);
  assert.match(fs.readFileSync("apps/mobile/src/components/MfaChallenge.tsx", "utf8"), /issuer: "MYRYRA"/);
});
test("plans note about unavailable checkout only shows after the status loads", () => {
  assert.match(fs.readFileSync("src/app/planos/subscription-panel.tsx", "utf8"), /\{data && !data\.checkoutEnabled &&/);
});
