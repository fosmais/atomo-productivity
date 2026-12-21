// Android app v3: the full site inside the app. Run: npm test (apps/mobile).
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { decideNavigation, siteHosts, siteStartUrl, BEFORE_LOAD_SCRIPT, APP_USER_AGENT_TAG } from "../src/lib/site-shell.ts";

const BASE = "https://www.myryra.com";

test("start page is Você marked as the Android app", () => {
  assert.equal(siteStartUrl(BASE), "https://www.myryra.com/hoje?app=android");
  assert.equal(siteStartUrl("https://www.myryra.com/"), "https://www.myryra.com/hoje?app=android");
});

test("site hosts cover www and bare domain only", () => {
  assert.deepEqual([...siteHosts(BASE)].sort(), ["myryra.com", "www.myryra.com"]);
});

test("MYRYRA pages load inside the app", () => {
  for (const url of ["https://www.myryra.com/juntos", "https://myryra.com/casa", "https://www.myryra.com/junto/0123456789abcdef0123456789abcdef", "about:blank", "blob:https://www.myryra.com/x"])
    assert.equal(decideNavigation(url, BASE), "load", url);
});

test("other sites and phone apps open outside", () => {
  for (const url of ["https://wa.me/?text=oi", "https://www.google.com/calendar/render?action=TEMPLATE", "https://accounts.google.com/o/oauth2", "mailto:support@myryra.com", "tel:+5511999999999", "whatsapp://send?text=oi", "http://example.com"])
    assert.equal(decideNavigation(url, BASE), "external", url);
});

test("look-alikes and dangerous schemes are refused", () => {
  for (const url of ["https://www.myryra.com.evil.com/", "https://evilmyryra.com/", "javascript:alert(1)", "file:///sdcard/x", "intent://x#Intent;end", "http://www.myryra.com/", "not a url"])
    assert.notEqual(decideNavigation(url, BASE), "load", url);
  assert.equal(decideNavigation("javascript:alert(1)", BASE), "block");
  assert.equal(decideNavigation("http://www.myryra.com/", BASE), "block");
});

test("inner frames (captcha) load over https only", () => {
  assert.equal(decideNavigation("https://newassets.hcaptcha.com/captcha/v1/x", BASE, false), "load");
  assert.equal(decideNavigation("http://insecure.example/x", BASE, false), "block");
});

test("app marker: cookie the site reads and a user-agent tag", () => {
  assert.match(BEFORE_LOAD_SCRIPT, /myryra_app=android; Path=\/; Max-Age=31536000; SameSite=Lax; Secure/);
  assert.match(APP_USER_AGENT_TAG, /^MyryraApp\//);
});

test("store version 3 (1.1.0)", () => {
  const app = JSON.parse(readFileSync(new URL("../app.json", import.meta.url), "utf8")).expo;
  assert.equal(app.android.versionCode, 3);
  assert.equal(app.version, "1.1.0");
  const eas = JSON.parse(readFileSync(new URL("../eas.json", import.meta.url), "utf8"));
  assert.equal(eas.build.production.env.EXPO_PUBLIC_APP_VERSION, "1.1.0");
});

test("App shows the site and keeps file access closed", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  assert.match(src, /siteStartUrl\(BASE\)/);
  assert.match(src, /onShouldStartLoadWithRequest=\{onShouldStart\}/);
  assert.match(src, /allowFileAccess=\{false\}/);
  assert.match(src, /mixedContentMode="never"/);
  assert.match(src, /hardwareBackPress/);
});
