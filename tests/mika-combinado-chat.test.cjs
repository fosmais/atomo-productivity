const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const ts = require("typescript");
const read = p => fs.readFileSync(p, "utf8");
const load = (file, stubs = {}) => {
  const mod = { exports: {} };
  const req = n => n in stubs ? stubs[n] : n.startsWith("@/") ? load(`src/${n.slice(2)}.ts`, stubs) : n.startsWith(".") ? load(path.join(path.dirname(file), n) + ".ts", stubs) : require(n);
  new Function("module", "exports", "require", ts.transpileModule(read(file), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true } }).outputText)(mod, mod.exports, req);
  return mod.exports;
};
const d = load("src/lib/mika-chat/deal.ts");
const NOW = Date.parse("2026-12-31T19:30:00Z"); // quinta-feira, 16h30 em São Paulo
const u = text => ({ role: "user", text }), m = text => ({ role: "assistant", text });
const make = (text, p = {}) => d.toDeal(p, [u(text)], NOW);
const days = r => r.options.map(o => o.slice(0, 16));

test("os dias são calculados aqui, mesmo sem a IA", () => {
  const r = make("Marca um churrasco com a turma, sábado ou domingo às 13h");
  assert.deepEqual(r, { title: "Churrasco com a turma", options: ["2027-01-02T13:00:00-03:00", "2027-01-03T13:00:00-03:00"], replyBy: "2027-01-01", note: "", place: "", minPeople: 4, costCents: null, guessed: false });
  assert.equal(d.dealAnswer(r, false), 'Churrasco com a turma: sábado, 02/01 às 13h; ou domingo, 03/01 às 13h. O grupo responde até 01/01. Se estiver certo, toque em "Criar combinado" (ou responda sim). Depois é só mandar o link no grupo.');
  assert.match(d.dealAnswer(make("churrasco com a turma, sábado ou domingo"), false), /confira esse/);
  assert.deepEqual(days(make("futebol com a galera sexta às 20h ou sábado às 9h")), ["2027-01-01T20:00", "2027-01-02T09:00"]);
  assert.deepEqual(days(make("pizza com a família 9/1, 10/1 ou 16/1")), ["2027-01-09T20:00", "2027-01-10T20:00", "2027-01-16T20:00"]);
  assert.deepEqual(days(make("churrasco com o pessoal no fim de semana que vem, quando todo mundo puder")), ["2027-01-09T12:00", "2027-01-10T12:00"]);
  assert.deepEqual(days(make("festa com a turma dias 9, 10 e 16 de janeiro, qual o melhor dia")), ["2027-01-09T12:00", "2027-01-10T12:00", "2027-01-16T12:00"]);
});
test("a IA que erra o dia da semana não muda o que a pessoa disse", () => {
  const r = make("churrasco com a turma, sábado ou domingo", { route: "deal", deal_title: "Churrasco da turma", deal_options: [{ date: "2027-01-01", time: "12:00" }, { date: "2027-01-04", time: "12:00" }] });
  assert.equal(r.title, "Churrasco da turma");
  assert.deepEqual(days(r), ["2027-01-02T12:00", "2027-01-03T12:00"]);
});
test("valor, mínimo e prazo só quando a pessoa disse; prazo não vira opção", () => {
  const a = make("jantar com os amigos dia 9 ou 10 às 20h, R$ 80 por pessoa, mínimo 6");
  assert.deepEqual([a.minPeople, a.costCents, days(a)], [6, 8000, ["2027-01-09T20:00", "2027-01-10T20:00"]]);
  const b = make("reunião do grupo sábado 9/1 ou domingo 10/1 às 8 da noite, respondam até quarta");
  assert.deepEqual([days(b), b.replyBy], [["2027-01-09T20:00", "2027-01-10T20:00"], "2027-01-06"]);
  assert.equal(make("churrasco com a turma, sábado ou domingo", { route: "deal", deal_place: "Parque Ibirapuera" }).place, "");
  assert.equal(make("churrasco com a turma na chácara, sábado ou domingo", { route: "deal", deal_place: "chácara" }).place, "chácara");
});
test("compromisso já decidido, pergunta e lembrete não viram combinado", () => {
  for (const s of ["Jantar com amigos sábado às 20h", "natação sábado com a turma e domingo visita à família", "Como funciona o tá combinado?", "me lembre de ligar para a turma sábado ou domingo", "dentista sexta ou sábado", "quanto custa o plano?"]) assert.equal(make(s), null, s);
});
test("sem dia, o cartão abre para escolher; dia passado, link e excesso não entram", () => {
  const r = make("bora marcar cinema com as amigas, ver o melhor dia");
  assert.deepEqual([r.title, r.options, r.replyBy], ["Cinema com as amigas", [], ""]);
  assert.match(d.dealAnswer(r, false), /^Escolha no cartão/);
  assert.deepEqual(make("x", { route: "deal", deal_title: "Praia", deal_options: [{ date: "2020-01-01", time: "10:00" }, { date: "2027-02-31", time: "10:00" }, { date: "2027-01-05", time: "99:00" }] }).options, ["2027-01-05T12:00:00-03:00"]);
  assert.equal(make("x", { route: "deal", deal_title: "Veja golpe.com" }), null);
  assert.equal(make("x", { route: "deal", deal_title: "Praia", deal_options: Array.from({ length: 9 }, (_, i) => ({ date: `2027-01-1${i}`, time: "10:00" })) }).options.length, 5);
});
test("correção na conversa: 'tira o domingo' usa a lista completa que a IA refez", () => {
  const turns = [u("churrasco com a turma, sábado ou domingo"), m("Confira o combinado abaixo"), u("tira o domingo e coloca o sábado 16")];
  const r = d.toDeal({ route: "deal", deal_title: "Churrasco", deal_options: [{ date: "2027-01-02", time: "12:00" }, { date: "2027-01-16", time: "12:00" }] }, turns, NOW);
  assert.deepEqual(days(r), ["2027-01-02T12:00", "2027-01-16T12:00"]);
  const later = [u("marca um churrasco com a turma"), m("Escolha no cartão"), u("sábado ou domingo às 13h")];
  assert.deepEqual(days(d.toDeal({ route: "deal", deal_title: "Churrasco" }, later, NOW)), ["2027-01-02T13:00", "2027-01-03T13:00"]);
});

const ask = async (text, { reply, allowed = true, boom = false } = {}) => {
  class OpenAI { chat = { completions: { create: async () => { if (boom) throw new Error("x"); return { choices: [{ message: { content: JSON.stringify(reply ?? {}) } }] }; } } }; }
  const NextResponse = class { static json(body) { return { body }; } };
  const none = { "@/lib/support/self-service": { detectIntent: () => null, planSnapshot: async () => ({}), openCharge: async () => null }, "@/lib/rate-limit": { checkConciergeRateLimit: async () => ({ allowed }) }, "@/lib/mika-chat/agenda-view": { agendaView: async () => "" },
    "@/lib/supabase/route-auth": { noStore: {}, readSmallJson: async () => ({ messages: [u(text)] }), requireUser: async () => ({ user: { id: "u" }, supabase: {} }) }, "next/server": { NextResponse }, openai: { __esModule: true, default: OpenAI } };
  const key = process.env.OPENAI_API_KEY; process.env.OPENAI_API_KEY = "teste";
  try { return (await load("src/app/api/support/mika/route.ts", none).POST({ headers: new Headers() })).body; } finally { if (key === undefined) delete process.env.OPENAI_API_KEY; else process.env.OPENAI_API_KEY = key; }
};
test("servidor: vira combinado mesmo se a IA escolher 'agenda', cair ou o limite do dia acabar", async () => {
  const text = "churrasco com a turma, sábado ou domingo às 13h";
  for (const o of [{ reply: { route: "agenda", answer: "Preparei 2 compromissos.", items: [{ kind: "event", title: "Churrasco", date: "2027-01-02", time: "13:00" }, { kind: "event", title: "Churrasco", date: "2027-01-03", time: "13:00" }] } }, { boom: true }, { allowed: false }]) {
    const r = await ask(text, o);
    assert.equal(r.handoff.route, "deal"); assert.equal(r.handoff.deal.options.length, 2); assert.match(r.answer, /Criar combinado/); assert.equal(r.needsTicket, false);
  }
  const agenda = await ask("Jantar com amigos amanhã às 20h", { reply: { route: "agenda", answer: "ok", items: [{ kind: "event", title: "Jantar com amigos", date: "2099-01-02", time: "20:00" }] } });
  assert.equal(agenda.handoff.route, "agenda");
});
test("tela: nada é criado sem o toque ou o 'sim', uma vez só, e quem envia o link é a pessoa", () => {
  const card = read("src/components/deal-card.tsx"), desk = read("src/components/mika-help-desk.tsx"), form = read("src/app/combinado/deals-app.tsx");
  assert.match(card, /if \(busy\.current \|\| created\) return;/);
  assert.doesNotMatch(card, /useEffect/);
  assert.match(desk, /handoff\?\.route === "deal"\) && saysYes\(question\)/);
  assert.match(form, /if \(!missing && !busy\) submit\(\)/);
});

test("lugar dito na frase, sem confundir com o dia", () => {
  for (const [s, p] of [["churrasco com a turma no parque da cidade, sábado ou domingo", "Parque da cidade"], ["pizza com a galera na casa da Ana sexta ou sábado às 20h", "Casa da Ana"], ["futebol com o pessoal no sábado ou no domingo", ""], ["festa com a turma no fim de semana que vem ou no feriado", ""], ["churrasco com a turma em janeiro, dia 9 ou 10", ""]]) assert.equal(d.placeIn(s), p, s);
});
test("frase pronta que a MIKA devolve cria o combinado certo", () => {
  const r = make("Criar combinado: Pizza, sexta 01/01 às 20h ou sábado 09/01 às 19h30, em Casa da Ana");
  assert.deepEqual([r.title, days(r), r.place, r.guessed], ["Pizza", ["2027-01-01T20:00", "2027-01-09T19:30"], "Casa da Ana", false]);
});

const chat = (db = {}) => {
  const calls = [];
  const q = { select: () => q, eq: () => q, gte: () => q, limit: async () => ({ data: db.same ?? [] }) };
  const admin = { from: () => q, auth: { admin: { getUserById: async () => ({ data: { user: { user_metadata: { full_name: db.full } } } }) } }, rpc: async (n, a) => { calls.push([n, a]); return db.error ? { data: null, error: { code: db.error } } : { data: "b".repeat(32), error: null }; } };
  const { chatDeal } = load("src/lib/mika-chat/deal-chat.ts", { "server-only": {}, "@/lib/deals/server": { dealError: c => ({ error: c === "23514" ? "Você já tem 5 combinados abertos." : "Tente de novo." }) } });
  return { calls, say: (t, name = "Lipe") => chatDeal(admin, "dono", t, name) };
};
test("Telegram: cria para a conta ligada e entrega o convite pronto para encaminhar", async () => {
  const c = chat({ full: "Felipe Souza" }), [first, invite] = await c.say("Marca um churrasco com a turma no parque, sábado ou domingo às 13h");
  assert.equal(c.calls.length, 1);
  assert.deepEqual([c.calls[0][0], c.calls[0][1].p_owner, c.calls[0][1].p_from, c.calls[0][1].p_place, c.calls[0][1].p_options.length], ["myryra_deal_create_for", "dono", "Felipe", "Parque", 2]);
  assert.match(first, /Combinado criado: \*Churrasco com a turma\*[\s\S]*Encaminhe a próxima mensagem/);
  assert.match(invite, /^\*Churrasco com a turma\*: bora fechar\?[\s\S]*combinado\/b{32}$/);
});
test("Telegram: falta algo, pergunta com a frase inteira e não cria; repetido não duplica; limite avisa", async () => {
  const c = chat();
  const [hour] = await c.say("churrasco com a turma, sábado ou domingo");
  const again = d.toDeal({}, [u(hour.split("\n\n")[1])], Date.now());
  assert.deepEqual([again.title, again.options.length, again.guessed], ["Churrasco com a turma", 2, false]);
  assert.match((await c.say("marca um futebol com a galera, vê o melhor dia"))[0], /Criar combinado: Futebol com a galera/);
  assert.match((await c.say("quero criar um combinado"))[0], /numa mensagem só/);
  assert.equal(await c.say("dentista sexta às 15h"), null);
  assert.equal(c.calls.length, 0);
  const text = "pizza com a galera, sexta ou sábado às 20h", same = chat({ same: [{ token: "c".repeat(32), options: d.toDeal({}, [u(text)], Date.now()).options }] });
  assert.match((await same.say(text))[1], /c{32}$/); assert.equal(same.calls.length, 0);
  const full = await chat({ error: "23514" }).say(text);
  assert.match(full[0], /Não criei o combinado\. Você já tem 5/); assert.equal(full.length, 1);
});
test("conversa: antes da agenda, nunca no WhatsApp, e tarefa pedida continua tarefa", () => {
  const core = read("src/lib/mika-chat/core.ts");
  assert.match(core, /!ch\.focused && quick\?\.kind !== "task"/);
  assert.ok(core.indexOf("await chatDeal(") < core.indexOf("const soon = chatReminder") && core.indexOf("await chatDeal(") < core.indexOf("await understand("));
  assert.match(read("src/app/api/whatsapp/webhook/route.ts"), /focused: true/);
  const { helpFor } = load("src/lib/whatsapp/brain.ts");
  assert.match(helpFor("Telegram"), /churrasco com a turma/); assert.doesNotMatch(helpFor("WhatsApp"), /churrasco/);
});

test("pedido real de 31/12: 'sábado ou 16 às 13h' são dois dias, os dois às 13h", () => {
  assert.deepEqual([days(make("Marca um churrasco com a turma, sábado ou 16 às 13h")), make("Marca um churrasco com a turma, sábado ou 16 às 13h").guessed], [["2027-01-02T13:00", "2027-01-16T13:00"], false]);
  assert.deepEqual(days(make("pizza com a galera dia 9 às 20h ou 16 às 19h ou 23")), ["2027-01-09T20:00", "2027-01-16T19:00", "2027-01-23T19:00"]);
  for (const s of ["jantar com a turma sábado às 19h ou 20h", "churrasco com a turma sábado, 10 ou 12 pessoas"]) assert.ok(d.daysIn(s, NOW).length <= 1, s);
  const r = d.toDeal({ route: "deal", deal_title: "Churrasco", deal_options: [{ date: "2027-01-02", time: null }, { date: "2027-01-16", time: "13:00" }] }, [u("tira o domingo e coloca o sábado 16")], NOW);
  assert.deepEqual([days(r), r.guessed], [["2027-01-02T13:00", "2027-01-16T13:00"], false]);
});
