const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const ts = require("typescript");
const { generateKeyPairSync, verify } = require("node:crypto");
const read = p => fs.readFileSync(p, "utf8");
const device = require("../src/lib/push/app-device.ts");
const load = (file, deps, globals = {}) => {
  const mod = { exports: {} }, names = Object.keys(globals);
  new Function("module", "exports", "require", ...names, ts.transpileModule(read(file), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText)(mod, mod.exports, n => deps[n] ?? require(n), ...names.map(n => globals[n]));
  return mod.exports;
};
const TOKEN = "fGk2_a-B:APA91bExemplo_0123456789";

test("endereço do app: ida e volta, e nada fora do formato", () => {
  for (const kind of ["token", "fid"]) assert.deepEqual(device.appTarget(device.appEndpoint({ kind, id: TOKEN })), { kind, id: TOKEN });
  for (const bad of [null, "x", { kind: "web", id: TOKEN }, { kind: "token", id: "curto" }, { kind: "token", id: TOKEN + "/../x" }]) assert.equal(device.appEndpoint(bad), null);
  assert.equal(device.appTarget("https://fcm.googleapis.com/fcm/send/abc"), null);
});

const { privateKey, publicKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
const account = { project_id: "myryra-teste", client_email: "a@b.iam", private_key: privateKey.export({ type: "pkcs8", format: "pem" }) };
function sender(answer) {
  const calls = [];
  const fetch = async (url, init) => { calls.push([url, init]); return url.includes("oauth2") ? { ok: true, status: 200, json: async () => ({ access_token: "tk", expires_in: 3600 }) } : answer; };
  const fcm = load("src/lib/push/fcm.ts", { "server-only": {} }, { fetch, process: { env: { FIREBASE_SERVICE_ACCOUNT: JSON.stringify(account) } }, console: { error: () => {} } });
  const web = load("src/lib/push/web-push.ts", { "server-only": {}, "@/lib/push/app-device": device, "@/lib/push/fcm": fcm }, { process: { env: {} } });
  return { fcm, web, calls };
}
const phone = { endpoint: device.appEndpoint({ kind: "token", id: TOKEN }), p256dh: null, auth: null };
const fail = (status, errorCode) => ({ ok: false, status, json: async () => ({ error: { details: [{ errorCode }] } }) });

test("envio: o mesmo sendPush entrega ao app pelo Firebase, com a página do toque", async () => {
  const s = sender({ ok: true, status: 200 });
  assert.deepEqual(await s.web.sendPush(phone, { title: "Dentista", body: "Às 15h", url: "/passo/1", tag: "step-1" }, 600), { ok: true, status: 200, gone: false });
  const [url, init] = s.calls[1], m = JSON.parse(init.body).message;
  assert.equal(url, "https://fcm.googleapis.com/v1/projects/myryra-teste/messages:send"); assert.equal(init.headers.Authorization, "Bearer tk");
  assert.equal(m.token, TOKEN); assert.equal(m.notification, undefined); assert.deepEqual(m.android, { priority: "HIGH", ttl: "600s" });
  assert.equal(m.data.title, "Dentista"); assert.equal(m.data.message, "Às 15h"); assert.deepEqual(JSON.parse(m.data.body), { url: "/passo/1" }); assert.equal(m.data.tag, "step-1"); assert.equal(m.data.channelId, "avisos");
  assert.ok(Object.values(m.data).every(v => typeof v === "string"));
  await s.web.sendPush(phone, { title: "a", body: "b" }); assert.equal(s.calls.filter(c => c[0].includes("oauth2")).length, 1);
});

test("aparelho só é apagado quando o Google diz que ele não existe; erro na nossa chave não apaga ninguém", async () => {
  assert.equal((await sender(fail(404, "UNREGISTERED")).web.sendPush(phone, { title: "a", body: "b" })).gone, true);
  for (const e of [fail(403, "THIRD_PARTY_AUTH_ERROR"), fail(401, ""), fail(503, "UNAVAILABLE"), fail(400, "INVALID_ARGUMENT")]) await assert.rejects(sender(e).web.sendPush(phone, { title: "a", body: "b" }), /fcm_/);
});

test("assinatura da chave e chave inválida", () => {
  const { fcm } = sender({ ok: true });
  const [h, c, sig] = fcm.assertion(account, 1000).split(".");
  assert.ok(verify("sha256", Buffer.from(`${h}.${c}`), publicKey, Buffer.from(sig, "base64url")));
  assert.equal(JSON.parse(Buffer.from(c, "base64url")).exp, 4600);
  for (const raw of ["", "{}", "x", JSON.stringify({ ...account, project_id: "../x" })]) assert.equal(fcm.fcmAccount(raw), null);
});

test("chave colada com defeito comum ainda funciona; o motivo do erro nunca mostra a chave", () => {
  const { fcm } = sender({ ok: true }), good = JSON.stringify(account, null, 2);
  const pasted = { espacos: `\n  ${good}\n`, bom: "\uFEFF" + good, aspas: `'${good}'`, "aspas duplas": JSON.stringify(good), "sem chaves": good.slice(1, -1), "quebras reais": good.replace(/\\n/g, "\n"), base64: Buffer.from(good).toString("base64") };
  for (const [name, raw] of Object.entries(pasted)) { const r = fcm.readFcmAccount(raw); assert.ok(r.account, `${name}: ${r.problem}`); assert.ok(fcm.assertion(r.account, 1)); }
  const bad = { empty: " ", not_json_short_text: "minha chave", not_json_api_key: "AIzaSyExemplo", not_json_file_name: "myryra-firebase-adminsdk.json", not_json_email: "firebase-adminsdk@x.iam.gserviceaccount.com", not_json_key_id: "a1".repeat(20), not_json_with_key: account.private_key, wrong_file_google_services: '{"project_info":{"project_id":"x"}}', no_private_key: JSON.stringify({ ...account, private_key: undefined }), bad_private_key: JSON.stringify({ ...account, private_key: account.private_key.slice(0, 300) }) };
  for (const [reason, raw] of Object.entries(bad)) assert.deepEqual(fcm.readFcmAccount(raw), { problem: reason });
});

/** The real client module inside a fake app. */
function app({ permission = "undetermined", ask = "granted", knows = [], flag = null, id = TOKEN } = {}) {
  const store = new Map(flag ? [["myryra_push_owner", flag]] : []), known = new Set(knows), calls = [];
  let p = permission;
  const askNativePush = async action => { if (action === "enable" && p === "undetermined") p = ask; return { permission: p, device: p === "granted" ? { kind: "token", id } : null }; };
  const fetch = async (_u, init) => { const b = JSON.parse(init.body); calls.push([init.method, b]); if (init.method === "DELETE") known.delete(b.app.id); else if (b.check) return { ok: true, json: async () => ({ known: known.has(b.app.id), owner: "ana" }) }; else known.add(b.app.id); return { ok: true, json: async () => ({ owner: "ana" }) }; };
  const m = load("src/lib/push/client.ts", { "@/lib/android-app": { askNativePush, hasNativePush: () => true, isNativeAndroidShell: () => true } }, { fetch, navigator: {}, location: { pathname: "/" }, localStorage: { getItem: k => store.get(k) ?? null, setItem: (k, v) => store.set(k, v), removeItem: k => store.delete(k) } });
  return { ...m, known, calls };
}
test("app versão 4: ligar, recusar, desligar e troca do registro pelo Google", async () => {
  const a = app(); assert.equal(a.browserState(), "off"); assert.equal(await a.deviceState(), "off"); assert.equal(a.calls.length, 0);
  assert.equal((await a.enableDevice()).state, "on"); assert.equal(await a.deviceState(), "on");
  await a.disableDevice(); assert.equal(a.known.size, 0); assert.equal(await a.deviceState(), "off");
  assert.equal((await app({ ask: "denied" }).enableDevice()).state, "denied");
  const renewed = app({ permission: "granted", flag: "ana", knows: ["antigo"] }); assert.equal(await renewed.deviceState(), "on"); assert.ok(renewed.known.has(TOKEN));
  const other = app({ permission: "granted", flag: "bia" }); assert.equal(await other.deviceState(), "off"); assert.equal(other.known.size, 0);
});

test("API: registro inválido nunca vira 'apagar todos'; sem a chave, não diz que está ativo", () => {
  const api = read("src/app/api/push/subscribe/route.ts");
  assert.equal(api.split("body.app !== undefined && !app").length, 3);
  assert.match(api, /if \(!fcmConfigured\(\)\) return/);
  assert.match(api, /p_p256dh: null, p_auth: null/);
});
