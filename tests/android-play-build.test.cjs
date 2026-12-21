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
  assert.ok(Number.isInteger(app.android.versionCode) && app.android.versionCode >= 1);
  assert.equal(app.version, p.env.EXPO_PUBLIC_APP_VERSION);
  assert.match(app.version, /^\d+\.\d+\.\d+$/);
  assert.match(JSON.stringify(app.plugins), /Permita que a MIKA use o microfone/);
  const wf = read(".github/workflows/android-production-aab.yml");
  assert.match(wf, /workflow_dispatch/);
  assert.match(wf, /--profile production/);
  assert.match(wf, /only a publishable key is allowed/);
});

test("Play build: versionCode sobe e permissões que o app não usa ficam fora do pacote", () => {
  const app = JSON.parse(require("node:fs").readFileSync("apps/mobile/app.json", "utf8")).expo;
  assert.ok(app.android.versionCode >= 3);
  for (const p of ["SYSTEM_ALERT_WINDOW", "READ_EXTERNAL_STORAGE", "WRITE_EXTERNAL_STORAGE", "DUMP", "FOREGROUND_SERVICE_MEDIA_PLAYBACK"])
    assert.ok(app.android.blockedPermissions.includes(`android.permission.${p}`), p);
  assert.ok(!app.android.blockedPermissions.includes("android.permission.RECORD_AUDIO"));
  const audio = app.plugins.find((p) => Array.isArray(p) && p[0] === "expo-audio");
  assert.equal(audio[1].enableBackgroundPlayback, false);
  assert.equal(audio[1].recordAudioAndroid, true);
});

test("app Android: ícone próprio e frase nova, sem rótulos internos na tela", () => {
  const app = JSON.parse(read("apps/mobile/app.json")).expo;
  assert.equal(app.icon, "./assets/icon.png");
  assert.ok(fs.existsSync("apps/mobile/assets/icon.png") && fs.existsSync("apps/mobile/assets/adaptive-icon.png"));
  assert.equal(app.android.adaptiveIcon.foregroundImage, "./assets/adaptive-icon.png");
  for (const f of ["apps/mobile/App.tsx", "apps/mobile/src/components/LoginExperience.tsx", "apps/mobile/src/components/MobileHome.tsx"]) {
    const s = read(f);
    assert.doesNotMatch(s, /YOUR LIFE|Your life\. In sync|AURORA V2|COMECA/, f);
  }
  assert.match(read("apps/mobile/src/components/LoginExperience.tsx"), /com data marcada/);
  assert.match(read("apps/mobile/src/lib/build-info.ts"), /return `v\$\{version\}`;/);
});
