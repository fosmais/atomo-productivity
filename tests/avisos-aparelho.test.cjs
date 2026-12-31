const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const ts = require("typescript");
const read = p => fs.readFileSync(p, "utf8");

/** Runs the real client module in a fake browser with a fake push service and server. */
function browser({ permission = "granted", local = null, serverKnows = [], owner = "ana", flag = null, saveOk = true, native = false, ask = permission } = {}) {
  const store = new Map(flag ? [["myryra_push_owner", flag]] : []);
  const known = new Set(serverKnows), calls = [];
  let n = 0, sub = null;
  const make = endpoint => ({ endpoint, toJSON: () => ({ endpoint, keys: {} }), unsubscribe: async () => { sub = null; return true; } });
  if (local) sub = make(local);
  const reg = { pushManager: { getSubscription: async () => sub, subscribe: async () => (sub = make(`new-${++n}`)) } };
  const Notification = { permission, requestPermission: async () => (Notification.permission = ask) };
  const navigator = { userAgent: "Chrome", serviceWorker: { getRegistration: async () => reg, register: async () => reg, ready: Promise.resolve(reg) } };
  const fetch = async (url, init) => {
    const b = JSON.parse(init.body ?? "{}"); calls.push([init.method, b]);
    if (init.method === "DELETE") { known.delete(b.endpoint); return { ok: true, json: async () => ({}) }; }
    if (b.check) return { ok: true, json: async () => ({ known: known.has(b.endpoint), owner }) };
    if (!saveOk) return { ok: false, json: async () => ({ error: "x" }) };
    known.add(b.endpoint); return { ok: true, json: async () => ({ ok: true, owner }) };
  };
  const mod = { exports: {} };
  const code = ts.transpileModule(read("src/lib/push/client.ts"), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  new Function("module", "exports", "require", "process", "navigator", "window", "Notification", "localStorage", "fetch", "location", code)(
    mod, mod.exports, () => ({ isNativeAndroidShell: () => native, hasNativePush: () => false }), { env: { NEXT_PUBLIC_VAPID_PUBLIC_KEY: "AAAA" } }, navigator,
    { PushManager: 1, Notification }, Notification, { getItem: k => store.get(k) ?? null, setItem: (k, v) => store.set(k, v), removeItem: k => store.delete(k) }, fetch, { pathname: "/hoje" });
  return { ...mod.exports, known, calls, store, sub: () => sub };
}

test("o servidor apagou a inscrição: a tela não diz 'ativo' à toa, o aparelho é religado com endereço novo", async () => {
  const b = browser({ local: "morto", flag: "ana" });
  assert.equal(await b.deviceState(), "on");
  assert.deepEqual([...b.known], ["new-1"]);
});
test("não religa para outra conta, nem depois de a pessoa desligar", async () => {
  const other = browser({ local: "morto", flag: "ana", owner: "bia" });
  assert.equal(await other.deviceState(), "off"); assert.equal(other.known.size, 0);
  const b = browser({ local: "e1", serverKnows: ["e1"], flag: "ana" });
  await b.disableDevice();
  assert.equal(await b.deviceState(), "off"); assert.equal(b.known.size, 0);
});
test("já registrado: só confere, sem criar inscrição", async () => {
  const b = browser({ local: "e1", serverKnows: ["e1"] });
  assert.equal(await b.deviceState(), "on"); assert.equal(b.calls.length, 1); assert.equal(b.sub().endpoint, "e1");
});
test("ativar: sucesso, recusa, fechar a pergunta e falha ao salvar", async () => {
  assert.equal((await browser({ permission: "default", ask: "granted" }).enableDevice()).state, "on");
  assert.equal((await browser({ permission: "default", ask: "denied" }).enableDevice()).state, "denied");
  assert.equal((await browser({ permission: "default", ask: "default" }).enableDevice()).state, "off");
  const failed = browser({ saveOk: false }); const r = await failed.enableDevice();
  assert.equal(r.state, "off"); assert.ok(r.error); assert.equal(failed.sub(), null);
});
test("app Android sem push e permissão não dada: nada é pedido ao servidor", async () => {
  const b = browser({ native: true }); assert.equal(await b.deviceState(), "unsupported"); assert.equal(b.calls.length, 0);
  const d = browser({ permission: "default" }); assert.equal(await d.deviceState(), "off"); assert.equal(d.calls.length, 0);
});
test("convite no primeiro compromisso, no máximo semanal e fora do chat da MIKA", () => {
  assert.match(read("src/lib/event-cloud.ts"), /start\.getTime\(\) > Date\.now\(\)\) window\.dispatchEvent\(new Event\("myryra:event-saved"\)\)/);
  const ui = read("src/components/push-invite.tsx");
  assert.match(ui, /mika-help-desk/); assert.match(ui, /7 \* 86_400_000/); assert.match(ui, /tg\?\.linked/);
  assert.match(read("src/components/universe-nav.tsx"), /<PushInvite \/>/);
  assert.match(read("public/sw.js"), /pushsubscriptionchange/);
  assert.match(read("src/app/api/push/subscribe/route.ts"), /body\.check === true/);
});
