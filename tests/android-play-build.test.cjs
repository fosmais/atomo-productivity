const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const read = p => fs.readFileSync(p, "utf8");

test("Play build: production profile is an app bundle pointed at PROD with public values only", () => {
  const eas = JSON.parse(read("apps/mobile/eas.json"));
  const p = eas.build.production;
  assert.equal(p.android.buildType, "app-bundle");
  assert.equal(p.env.EXPO_PUBLIC_APP_ENV, "production");
  assert.equal(p.env.EXPO_PUBLIC_MYRYRA_API_URL, "https://www.myryra.com");
  assert.equal(p.env.EXPO_PUBLIC_SUPABASE_URL, "https://qothgddrvrpeqsprslqk.supabase.co");
  assert.match(p.env.EXPO_PUBLIC_SUPABASE_ANON_KEY, /^sb_publishable_/);
  assert.doesNotMatch(JSON.stringify(p.env), /service_role|sb_secret_|secret/i);
  const app = JSON.parse(read("apps/mobile/app.json")).expo;
  assert.equal(app.android.package, "com.myryra.app");
  assert.equal(app.android.versionCode, 1);
  assert.equal(app.version, "1.0.0");
  assert.match(JSON.stringify(app.plugins), /Permita que a MIKA use o microfone/);
  const wf = read(".github/workflows/android-production-aab.yml");
  assert.match(wf, /workflow_dispatch/);
  assert.match(wf, /--profile production/);
  assert.match(wf, /only a publishable key is allowed/);
});
