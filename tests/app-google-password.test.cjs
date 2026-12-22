// 22/12: 31 of 41 accounts were created with Google and have no password; the Android app has no Google button.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const ts = require("typescript");
const read = p => fs.readFileSync(path.join(__dirname, "..", p), "utf8");
const load = (rel, mocks) => {
  const mod = { exports: {} };
  new Function("require", "module", "exports", ts.transpileModule(read(rel), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText)(n => mocks[n] ?? require(n), mod, mod.exports);
  return mod.exports;
};

test("link de senha não fica preso ao navegador que pediu", async () => {
  const keep = { ...process.env };
  try {
    process.env.NEXT_PUBLIC_SUPABASE_URL = "https://x.supabase.co"; process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = "k";
    let opts, sent;
    const { sendPasswordLink } = load("src/lib/auth/password-link.ts", { "@supabase/supabase-js": { createClient: (_u, _k, o) => { opts = o; return { auth: { resetPasswordForEmail: async (...a) => { sent = a; return { error: null }; } } }; } } });
    await sendPasswordLink("a@b.c", "tok");
    assert.equal(opts.auth.flowType, "implicit");
    assert.equal(opts.auth.persistSession, false);
    assert.deepEqual(sent, ["a@b.c", { redirectTo: "https://www.myryra.com/auth/recovery-callback", captchaToken: "tok" }]);
  } finally { process.env = keep; }
});

test("endereço do link: só aceita sessão de recuperação completa", () => {
  const { readRecoveryHash } = load("src/lib/auth/password-link.ts", {});
  assert.deepEqual(readRecoveryHash("#access_token=a&refresh_token=b&type=recovery"), { kind: "session", accessToken: "a", refreshToken: "b" });
  assert.equal(readRecoveryHash("#access_token=a&refresh_token=b&type=magiclink").kind, "error");
  assert.equal(readRecoveryHash("#access_token=a&type=recovery").kind, "error");
  assert.equal(readRecoveryHash("#error=access_denied&error_code=otp_expired").kind, "error");
  assert.equal(readRecoveryHash("").kind, "none");
});

test("app Android: explica a conta do Google, e os planos dizem que não há assinatura no app", () => {
  const login = read("src/app/login/page.tsx");
  assert.match(login, /googleEnabled && nativeApp && !isSignup &&/);
  assert.match(login, /Receber link para criar senha/);
  assert.doesNotMatch(login, /createClient\(\)\.auth\.resetPasswordForEmail/);
  assert.match(read("src/app/planos/pricing-cards.tsx"), /inAndroidApp \? "Assinatura ainda não disponível no app" : "Em breve"/);
  const reset = read("src/app/auth/reset-password/page.tsx");
  assert.match(reset, /await save\(\);/);
  assert.match(reset, /history\.replaceState\(null, "", window\.location\.pathname\)/);
});
