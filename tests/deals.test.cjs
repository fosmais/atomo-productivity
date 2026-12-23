const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const ts = require("typescript");
const read = p => fs.readFileSync(path.join(__dirname, "..", p), "utf8");
const load = rel => { const m = { exports: {} }; new Function("require", "module", "exports", ts.transpileModule(read(rel), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText)(n => n === "../together/rules" ? load("src/lib/together/rules.ts") : require(n), m, m.exports); return m.exports; };
const { bestDeal, groupFor, dealHint } = load("src/lib/deals/engine.ts");
const R = load("src/lib/deals/rules.ts");
const O = ["2027-01-08T15:00:00Z", "2027-01-15T15:00:00Z", "2027-01-22T15:00:00Z"], NOW = Date.parse("2026-12-23T00:00:00Z");
const a = (id, choices, o = {}) => ({ id, choices, costOk: true, minPeople: null, ...o });

test("Ubatuba: escolhe a data com mais gente, respeitando valor e mínimo de cada um", () => {
  const people = [a("ana", [1, 2]), a("beto", [2], { minPeople: 4 }), a("cida", [2, 3]), a("duda", [2], { costOk: false }), a("edu", [3])];
  assert.deepEqual(bestDeal(O, 4, people, true, NOW), { option: 2, people: 4, included: ["ana", "beto", "cida"] });
  assert.equal(bestDeal(O, 4, people, false, NOW).people, 5);
});

test("mínimos em cadeia: a saída de um derruba quem dependia dele", () => {
  assert.deepEqual(groupFor(1, [a("a", [1], { minPeople: 5 }), a("b", [1], { minPeople: 4 }), a("c", [1], { minPeople: 3 }), a("d", [2])], false), []);
  assert.deepEqual(groupFor(1, [a("a", [1], { minPeople: 3 }), a("b", [1], { minPeople: 3 }), a("c", [1], { minPeople: 9 })], false), ["a", "b"]);
});

test("empate fica com a primeira data; data passada e sem solução não fecham", () => {
  const tie = [a("a", [1, 2]), a("b", [1, 2])];
  assert.equal(bestDeal(O, 3, tie, false, NOW).option, 1);
  assert.equal(bestDeal(O, 3, tie, false, Date.parse("2027-01-10T00:00:00Z")).option, 2);
  assert.equal(bestDeal(O, 4, tie, false, NOW), null);
  assert.equal(bestDeal(O, 2, [], false, NOW), null);
});

test("dica nunca fala de uma pessoa; valor só aparece como dica com 3 ou mais respostas", () => {
  assert.deepEqual(dealHint(O, 5, [a("a", [1])], false, NOW), { kind: "missing", n: 3 });
  assert.deepEqual(dealHint(O, 3, [a("a", [1]), a("b", [2])], false, NOW), { kind: "nofit" });
  assert.deepEqual(dealHint(O, 4, [a("a", [1]), a("b", [1]), a("c", [1], { costOk: false })], true, NOW), { kind: "cost" });
  assert.deepEqual(dealHint(O, 2, [a("a", [1], { costOk: false })], true, NOW), { kind: "nofit" });
});

test("entradas e mensagens", () => {
  assert.deepEqual([R.centsOf("800"), R.centsOf("1.200,50"), R.centsOf("1200.50"), R.centsOf("1.200"), R.centsOf(""), R.centsOf("abc")], [80000, 120050, 120050, 120000, null, null]);
  assert.deepEqual(R.choicesOf([2, 1, 2], 3), [1, 2]); assert.equal(R.choicesOf([4], 3), null); assert.deepEqual(R.choicesOf([], 3), []);
  assert.deepEqual(R.datesOf(["2027-01-15T12:00:00-03:00", "2027-01-08T12:00:00-03:00"], NOW), O.slice(0, 2).map(x => new Date(x).toISOString()));
  assert.equal(R.datesOf(["2026-01-01T12:00:00-03:00"], NOW), null);
  assert.equal(R.whenPt(O[0]), "sexta, 08/01 às 12h");
  const d = { title: "Churrasco", place: "Casa do Beto", options: O, minPeople: 6, costCents: 5000, replyBy: "2027-01-05", link: R.dealLink("t") };
  assert.match(R.inviteText(d), /3 datas possíveis[\s\S]*Casa do Beto · R\$ 50,00 por pessoa · sai com 6 pessoas[\s\S]*até 05\/01, sem baixar nada:\nhttps:\/\/www\.myryra\.com\/combinado\/t$/);
  assert.match(R.closedText({ ...d, at: O[0], names: ["Felipe", "Ana"] }), /Tá combinado!\* Churrasco\nsexta, 08\/01 às 12h, Casa do Beto\nVão: Felipe, Ana/);
});

test("privacidade: condições de uma pessoa nunca saem para outra", () => {
  const owner = read("src/app/api/deals/route.ts"), pub = read("src/app/api/combinado/[token]/route.ts");
  const get = owner.slice(owner.indexOf("export async function GET"), owner.indexOf("export async function POST"));
  assert.match(get, /people: rs\.map\(r => \(\{ id: r\.id, name: r\.name, brings: [^}]*included: r\.included \}\)\)/);
  assert.doesNotMatch(get, /r\.(choices|cost_ok|min_people|secret)/);
  const pget = pub.slice(pub.indexOf("export async function GET"), pub.indexOf("export async function POST"));
  assert.doesNotMatch(pget.replace(/me: me \?[^\n]*/, ""), /\.(choices|cost_ok)|r\.min_people/);
  assert.match(pub, /request\.headers\.get\("x-reply-key"\)/);
  const sql = read("supabase/migrations/20261223000000_deals.sql");
  assert.doesNotMatch(sql, /grant select on public\.myryra_deal_replies|on public\.myryra_deal_replies for select/);
  assert.match(read("src/app/api/push/dispatch/route.ts"), /myryra_deal_purge/);
  assert.match(read("supabase/migrations/20261223210000_deal_purge_all.sql"), /delete from public\.myryra_deals d where d\.expires_at < now\(\) or d\.status = 'canceled'/);
  for (const call of pub.match(/tellOwner\([^\n]*/g) ?? []) assert.doesNotMatch(call, /\bname\b/);
});

test("visível na Você: cartão e primeiro atalho", () => {
  const home = read("src/app/hoje/home-shelves.tsx");
  assert.match(home, /SHORTCUTS: Shortcut\[\] = \[\n  \{ label: "Combinado", href: "\/combinado", icon: "🤝" \}/);
  assert.match(home, /aria-labelledby="home-deal"/);
});

test("rascunho antes do login: forma conferida, vence em 7 dias e não aceita lixo", () => {
  const m = { exports: {} };
  new Function("require", "module", "exports", ts.transpileModule(read("src/lib/deals/draft.ts"), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText)(() => R, m, m.exports);
  const { readDealDraft } = m.exports, d = { title: "Churras", from: "Felipe", place: "", note: "", minPeople: 4, costCents: null, replyBy: "2027-01-05", options: ["2027-01-16T13:00:00-03:00"], savedAt: NOW };
  assert.deepEqual(readDealDraft(JSON.stringify(d), NOW + 1000), d);
  assert.deepEqual(readDealDraft({ ...d, extra: 1 }, NOW), d);
  for (const bad of [null, "", "{", [], { ...d, title: "" }, { ...d, options: [] }, { ...d, options: [1] }, { ...d, savedAt: NOW - 8 * 86_400_000 }, { ...d, savedAt: undefined }, { ...d, note: "x".repeat(281) }]) assert.equal(readDealDraft(bad, NOW), null);
});

test("combinado aberto: página pública, conta só para enviar, criado uma vez só", () => {
  const page = read("src/app/combinado/page.tsx"), app = read("src/app/combinado/deals-app.tsx"), login = read("src/app/login/page.tsx");
  assert.match(page, /if \(error \|\| !user\) return <OpenCombinado \/>;/);
  assert.match(page, /nextLevel === "aal2"[^\n]*redirect\("\/login\?next=%2Fcombinado"\)/);
  assert.ok(app.indexOf("dropDealDraft();") < app.indexOf('call("/api/deals", "POST", body)'));
  assert.match(app, /updateUser\(\{ data: \{ pending_deal: null \} \}\)/);
  assert.match(login, /pending_deal: deal/);
});

test("contagens do Combinado: só passos conhecidos, sem dado pessoal, com leitura para o dono", () => {
  const { sumDealSteps, dealAdvice } = load("src/lib/owner/deals.ts");
  const z = sumDealSteps([]);
  assert.match(dealAdvice(z), /Falta divulgar/);
  assert.match(dealAdvice(sumDealSteps([{ step: "open", n: 9 }])), /não escrevem/);
  assert.match(dealAdvice(sumDealSteps([{ step: "open", n: 9 }, { step: "draft", n: 4 }])), /criar a conta/);
  assert.match(dealAdvice({ ...z, created: 1 }), /ainda não foi aberto/);
  assert.match(dealAdvice({ ...z, created: 1, guest_open: 3 }), /ninguém responde/);
  assert.match(dealAdvice({ ...z, created: 1, guest_open: 3, reply: 2 }), /nenhuma data/);
  assert.match(dealAdvice({ ...z, created: 5, guest_open: 9, reply: 8, closed: 3, again: 2 }), /Meta batida/);
  assert.equal(sumDealSteps([{ step: "open", n: 2 }, { step: "open", n: 3 }, { step: "toString", n: 7 }]).open, 5);
  const route = read("src/app/api/telemetry/combinado/route.ts");
  assert.match(route, /new Set\(\["open", "draft", "guest_open"\]\)/);
  assert.doesNotMatch(route, /x-forwarded-for|user-agent|getUser/);
  assert.ok(read("src/app/dono/page.tsx").indexOf("notFound()") < read("src/app/dono/page.tsx").indexOf('from("myryra_deal_counts")'));
});
