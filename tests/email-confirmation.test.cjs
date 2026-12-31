const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const ts = require("typescript");
const read = (f) => fs.readFileSync(f, "utf8");

function route(auth) {
  const mod = { exports: {} };
  const res = (u) => ({ to: String(u), headers: { set: (_k, v) => { out.to = v; } }, cookies: { set() {} } });
  let out;
  const NextResponse = { redirect: (u) => (out = res(u)) };
  const client = { auth, from: () => ({ select: () => ({ eq: () => ({ neq: async () => ({ count: 0, error: null }) }) }) }) };
  const req = (n) => n === "next/server" ? { NextResponse } : n === "@/lib/household/start" ? { houseStart: (v) => (v === "/casa" ? v : null) } : n === "@/lib/deals/draft" ? { readDealDraft: (d) => d ?? null } : n === "@supabase/ssr" ? { createServerClient: () => client } : { firstDreamHref: (d) => (d ? `/journey?sonho=${d}` : null) };
  new Function("module", "exports", "require", "process", ts.transpileModule(read("src/app/auth/confirm/route.ts"), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText)(mod, mod.exports, req, { env: {} });
  return async (q) => { const r = await mod.exports.GET({ url: "https://www.myryra.com/auth/confirm" + q, cookies: { getAll: () => [], set() {} } }); return r.to.replace("https://www.myryra.com", ""); };
}
const withDeal = async () => ({ data: { user: { id: "u", user_metadata: { pending_deal: { title: "Churras" }, first_dream: "italia" } } }, error: null });
const ok = (d) => async () => ({ data: { user: { id: "u", user_metadata: d ? { first_dream: d } : {} } }, error: null });
const fail = async () => ({ data: {}, error: new Error("code verifier") });

test("link do e-mail de cadastro (?code=) entra na conta", async () => {
  assert.equal(await route({ exchangeCodeForSession: ok() })("?code=abc"), "/hoje");
  assert.equal(await route({ exchangeCodeForSession: ok("italia") })("?code=abc"), "/journey?sonho=italia");
});
test("quem escreveu um combinado antes da conta volta para enviar", async () => {
  assert.equal(await route({ exchangeCodeForSession: withDeal })("?code=abc"), "/combinado");
  assert.equal(await route({ verifyOtp: withDeal })("?token_hash=x&type=recovery"), "/auth/reset-password");
});
test("aberto em outro navegador: avisa que o e-mail foi confirmado", async () => {
  assert.equal(await route({ exchangeCodeForSession: fail })("?code=abc"), "/login?confirm=done");
});
test("link usado ou vencido, link novo com # e formato antigo", async () => {
  assert.equal(await route({})("?error=access_denied&error_code=otp_expired"), "/login?error=confirm");
  assert.equal(await route({})(""), "/login?confirm=check");
  assert.equal(await route({ verifyOtp: ok() })("?token_hash=x&type=signup"), "/hoje");
  assert.equal(await route({ verifyOtp: fail })("?token_hash=x&type=signup"), "/login?error=confirm");
  assert.equal(await route({ verifyOtp: ok() })("?token_hash=x&type=bogus"), "/login?error=confirm");
});
test("login: avisos claros, novo link e nada da sessão na barra de endereço", () => {
  const l = read("src/app/login/page.tsx");
  assert.match(l, /E-mail confirmado! Agora entre/);
  assert.match(l, /auth\.resend\(\{\s*type: "signup"/);
  assert.match(l, /history\.replaceState\(null, "", "\/login"\)/);
});
