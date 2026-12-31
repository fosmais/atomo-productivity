const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const crypto = require("node:crypto");
const { execFileSync } = require("node:child_process");
const read = p => fs.readFileSync(p, "utf8");

test("web push payload decrypts per RFC 8291 and VAPID JWT verifies", () => {
  if (Number(process.versions.node.split(".")[0]) < 22) return;
  fs.writeFileSync("/tmp/web-push-test.mts", read("src/lib/push/web-push.ts").replace('import "server-only";', "").replace(/^import .* from "@\/.*;$/gm, ""));
  const ua = crypto.createECDH("prime256v1"); ua.generateKeys();
  const auth = crypto.randomBytes(16);
  const v = crypto.createECDH("prime256v1"); v.generateKeys();
  const out = JSON.parse(execFileSync(process.execPath, ["--experimental-strip-types", "--no-warnings", "-e", `
    import("/tmp/web-push-test.mts").then(m => console.log(JSON.stringify({
      rec: m.encryptPayload(Buffer.from("ola"), Buffer.from("${ua.getPublicKey("base64")}", "base64"), Buffer.from("${auth.toString("base64")}", "base64")).toString("base64"),
      jwt: m.vapidJwt("https://fcm.googleapis.com", "mailto:support@myryra.com", "${v.getPublicKey().toString("base64url")}", "${v.getPrivateKey().toString("base64url")}", 1800000000),
      allow: [m.isAllowedEndpoint("https://fcm.googleapis.com/fcm/send/a"), m.isAllowedEndpoint("https://evil.example/a"), m.isAllowedEndpoint("http://fcm.googleapis.com/a")]
    })))`]).toString());
  const rec = Buffer.from(out.rec, "base64");
  const salt = rec.subarray(0, 16), idlen = rec[20], asPub = rec.subarray(21, 21 + idlen), ct = rec.subarray(21 + idlen);
  const h = (k, d) => crypto.createHmac("sha256", k).update(d).digest();
  const ikm = h(h(auth, ua.computeSecret(asPub)), Buffer.concat([Buffer.from("WebPush: info\0"), ua.getPublicKey(), asPub, Buffer.from([1])]));
  const prk = h(salt, ikm);
  const d = crypto.createDecipheriv("aes-128-gcm", h(prk, Buffer.from("Content-Encoding: aes128gcm\0\x01", "binary")).subarray(0, 16), h(prk, Buffer.from("Content-Encoding: nonce\0\x01", "binary")).subarray(0, 12));
  d.setAuthTag(ct.subarray(ct.length - 16));
  const pt = Buffer.concat([d.update(ct.subarray(0, ct.length - 16)), d.final()]);
  assert.equal(pt.subarray(0, pt.length - 1).toString(), "ola");
  assert.equal(pt[pt.length - 1], 2);
  const [hh, cc, ss] = out.jwt.split(".");
  const P = v.getPublicKey();
  const key = crypto.createPublicKey({ key: { kty: "EC", crv: "P-256", x: P.subarray(1, 33).toString("base64url"), y: P.subarray(33).toString("base64url") }, format: "jwk" });
  assert.ok(crypto.verify("sha256", Buffer.from(hh + "." + cc), { key, dsaEncoding: "ieee-p1363" }, Buffer.from(ss, "base64url")));
  assert.deepEqual(out.allow, [true, false, false]);
});

test("dispatcher is secret-protected, logs before sending, and keys stay out of Git", () => {
  const api = read("src/app/api/push/dispatch/route.ts");
  assert.match(api, /timingSafeEqual/);
  assert.match(api, /secret\.length < 32/);
  assert.ok(api.indexOf('from("myryra_push_log").insert') < api.indexOf("sendPush(s,"));
  const sched = read("supabase/migrations/20261206231000_push_scheduler.sql");
  assert.match(sched, /vault\.decrypted_secrets/);
  assert.doesNotMatch(sched, /Bearer [A-Za-z0-9_-]{20,}/);
  const sql = read("supabase/migrations/20261206230000_web_push.sql");
  assert.match(sql, /grant select \(id, endpoint, created_at, last_sent_at\)/);
  assert.match(read("public/sw.js"), /startsWith\("\/"\)/);
});
