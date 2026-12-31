import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { answerScript, noticeUrl, parsePushRequest } from "../src/lib/native-push.ts";
import { BEFORE_LOAD_SCRIPT, siteHosts } from "../src/lib/site-shell.ts";

const BASE = "https://www.myryra.com", HOSTS = siteHosts(BASE);
const msg = (o: object) => JSON.stringify({ type: "myryra:push", id: "123-1", action: "enable", ...o });

test("only MYRYRA pages can ask, and only known actions", () => {
  assert.deepEqual(parsePushRequest(msg({}), `${BASE}/hoje`, HOSTS), { id: "123-1", action: "enable" });
  for (const url of ["https://evil.com/", "https://www.myryra.com.evil.com/", "http://www.myryra.com/", "about:blank", ""]) assert.equal(parsePushRequest(msg({}), url, HOSTS), null, url);
  for (const data of ["x", msg({ type: "other" }), msg({ id: "a);alert(1)" }), msg({ action: "read" })]) assert.equal(parsePushRequest(data, BASE, HOSTS), null, data);
});

test("the answer reaches the page as data, never as code", () => {
  let got: unknown;
  const s = answerScript("1-1", { permission: "granted", device: { kind: "token", id: "a\"</script>b" } });
  assert.doesNotMatch(s, /<\/script>/);
  class CustomEvent { detail: unknown; constructor(_t: string, o: { detail: unknown }) { this.detail = o.detail; } }
  new Function("window", "CustomEvent", s)({ dispatchEvent: (e: CustomEvent) => { got = e.detail; } }, CustomEvent);
  assert.deepEqual(got, { id: "1-1", permission: "granted", device: { kind: "token", id: "a\"</script>b" } });
});

test("a tapped notice opens only MYRYRA pages", () => {
  assert.equal(noticeUrl({ url: "/passo/1?t=abc" }, BASE), "https://www.myryra.com/passo/1?t=abc");
  for (const url of ["https://evil.com", "//evil.com/x", "/\\evil.com", "javascript:alert(1)", "", null, 3]) assert.equal(noticeUrl({ url }, BASE), null, String(url));
  assert.equal(noticeUrl(null, BASE), null);
});

test("version 4 announces itself to the site; icon, channel and Firebase file are wired", () => {
  assert.match(BEFORE_LOAD_SCRIPT, /MYRYRA_NATIVE_PUSH=true/);
  const read = (p: string) => readFileSync(new URL(p, import.meta.url), "utf8");
  assert.match(read("../app.json"), /"defaultChannel": "avisos"/);
  assert.ok(existsSync(new URL("../assets/notification-icon.png", import.meta.url)));
  assert.match(read("../app.config.js"), /googleServicesFile/);
  assert.match(read("../src/lib/notices.ts"), /request\.action === "enable" && !p\.granted/);
});
