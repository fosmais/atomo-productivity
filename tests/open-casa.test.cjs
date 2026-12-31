const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const ts = require("typescript");
const read = p => fs.readFileSync(p, "utf8");
const load = (file, req = require) => {
  const mod = { exports: {} };
  new Function("module", "exports", "require", "process", ts.transpileModule(read(file), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText)(mod, mod.exports, req, { env: {} });
  return mod.exports;
};
const invite = "/casa/convite/" + "a1".repeat(16);

test("destino da Casa: só a casa ou um convite dela, nunca outro endereço", () => {
  const { houseStart } = load("src/lib/household/start.ts");
  assert.equal(houseStart("/casa"), "/casa");
  assert.equal(houseStart(invite), invite);
  for (const v of ["https://golpe.com", "//golpe.com", "/casa/../dono", "/casa?x=1", "/hoje", invite + "/x", "", null, undefined, 3, {}]) assert.equal(houseStart(v), null, String(v));
});

test("confirmar o e-mail leva à Casa ou ao convite, uma vez; recuperar senha não", async () => {
  const { houseStart } = load("src/lib/household/start.ts");
  const go = async (meta, q) => {
    const cleared = [];
    const enter = async () => ({ data: { user: { id: "u", user_metadata: meta } }, error: null });
    const client = { auth: { exchangeCodeForSession: enter, verifyOtp: enter, updateUser: async v => { cleared.push(v); return {}; } }, from: () => ({ select: () => ({ eq: () => ({ neq: async () => ({ count: 0, error: null }) }) }) }) };
    let to;
    const NextResponse = { redirect: u => { to = String(u); return { headers: { set: (_k, v) => { to = v; } }, cookies: { set() {} } }; } };
    const req = n => n === "next/server" ? { NextResponse } : n === "@/lib/household/start" ? { houseStart } : n === "@/lib/deals/draft" ? { readDealDraft: d => d ?? null } : n === "@supabase/ssr" ? { createServerClient: () => client } : { firstDreamHref: () => null };
    await load("src/app/auth/confirm/route.ts", req).GET({ url: "https://www.myryra.com/auth/confirm" + q, cookies: { getAll: () => [], set() {} } });
    return [to.replace("https://www.myryra.com", ""), cleared];
  };
  assert.deepEqual(await go({ house_start: "/casa" }, "?code=a"), ["/casa", [{ data: { house_start: null } }]]);
  assert.equal((await go({ house_start: invite }, "?code=a"))[0], invite);
  assert.deepEqual(await go({ house_start: "https://golpe.com" }, "?code=a"), ["/hoje", []]);
  assert.deepEqual(await go({ house_start: "/casa" }, "?token_hash=x&type=recovery"), ["/auth/reset-password", []]);
});

test("login: o destino da Casa vai com a conta e vale no primeiro acesso em outro navegador", () => {
  const l = read("src/app/login/page.tsx");
  assert.match(l, /house \? \{ house_start: house \} : \{\}/);
  assert.match(l, /returnTo === HOME_PATH && house \? house : returnTo/);
  assert.match(l, /updateUser\(\{ data: \{ house_start: null \} \}\)/);
});

test("/casa sem conta explica antes de pedir cadastro e entra na busca", () => {
  const page = read("src/app/casa/page.tsx");
  assert.match(page, /if \(error \|\| !user\) return <OpenCasa \/>;/);
  assert.doesNotMatch(page, /index: false/);
  const open = read("src/app/casa/open-casa.tsx");
  assert.match(open, /\/login\?mode=signup&next=%2Fcasa/);
  assert.match(open, /Cada pessoa entra com a própria conta/);
  assert.match(read("src/app/sitemap.ts"), /\/casa`/);
});

test("página inicial: aulas da MIKA, e avaliação só nas missões com aula", () => {
  const home = read("src/app/page.tsx");
  for (const s of ["plano de aprendizado", "Agenda as aulas", "explica de outro jeito", "As missões com aula só contam com 70 pontos ou mais"]) assert.ok(home.includes(s), s);
  for (const f of ["src/app/page.tsx", "src/app/sonhos/[slug]/page.tsx"]) assert.doesNotMatch(read(f), /missão (só )?conta depois de uma avaliação/);
});
