const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const r = require("../src/lib/mika-chat/reminder.ts");
const read = p => fs.readFileSync(p, "utf8");
const u = text => ({ role: "user", text }), m = text => ({ role: "assistant", text });
const NOW = Date.parse("2026-12-30T21:10:20Z");

test("conversa real de 30/12: 'daqui a 5 minutos' vira lembrete, com o e-mail marcado, mesmo se a IA não ajudar", () => {
  const chat = [u("Me lembre daqui a 5 minutos"), m("Lembrete para daqui a 5 minutos preparado."), u("Me lembrar por email fulano@exemplo.com"), m("Não posso enviar lembretes por email."), u("Me lembre daqui a 5 minutos no celular"), m("Preparei um lembrete. Confirma?"), u("Sim")];
  for (const n of [1, 3, 5, 7]) assert.deepEqual(r.toReminder({ route: "support" }, chat.slice(0, n), NOW), { title: "Lembrete", at: "2026-12-30T21:16:00.000Z", email: true }, String(n));
  for (const s of ["Lembrete para daqui a 5 minutos preparado.", "Preparei um lembrete para você receber no celular.", "Vou te lembrar às 15h", "Seu lembrete foi criado."]) assert.ok(r.claimsReady(s), s);
  for (const s of ["Quando você quer ser lembrado?", "Ainda não salvei nada."]) assert.ok(!r.claimsReady(s), s);
});

test("tempo relativo é calculado aqui, não pela IA", () => {
  for (const [s, n] of [["daqui a 5 minutos", 5], ["em 2 horas", 120], ["daqui a meia hora", 30], ["daqui uma hora e meia", 90], ["em dez min", 10], ["daqui 1h", 60], ["in 5 minutes", 5], ["às 15h", null], ["daqui a 900 horas", null], ["comprar 5 pães", null]]) assert.equal(r.relativeMinutes(s), n, s);
});

test("só vale o pedido atual: horário próprio, pedido já salvo, outro assunto e 'antes' não herdam os 5 minutos", () => {
  const first = u("Me lembre daqui a 5 minutos");
  assert.equal(r.askedRelative([first, m("Marcado para 30/12, 18:16: Lembrete."), u("me lembre de comprar pão")]), null);
  assert.equal(r.askedRelative([first, m("ok"), u("me lembre às 15h da reunião")]), null);
  assert.equal(r.askedRelative([first, m("ok"), u("quanto custa o plano?")]), null);
  assert.equal(r.askedRelative([first, m("ok"), u("quanto custa o plano?"), m("R$"), u("sim")]), null);
  assert.equal(r.askedRelative([u("reunião daqui a 2 horas, me lembre 30 min antes")]), null);
  assert.equal(r.askedRelative([u("quero resolver isso em 5 minutos")]), null);
});

test("horário dito pela pessoa: vem da IA e é validado", () => {
  const p = (date, time, route = "reminder") => ({ route, items: [{ kind: "event", title: "Ligar para o João", date, time }] });
  const ask = [u("me lembre às 21h de ligar para o João")];
  assert.deepEqual(r.toReminder(p("2026-12-30", "21:00"), ask, NOW), { title: "Ligar para o João", at: "2026-12-31T00:00:00.000Z", email: true });
  assert.equal(r.toReminder(p("2026-12-30", "09:00"), ask, NOW), null);
  assert.equal(r.toReminder(p("2026-02-31", "09:00"), ask, NOW), null);
  assert.equal(r.toReminder(p("2026-12-30", "21:00", "agenda"), ask, NOW), null);
});

test("chat: 'sim' confirma o cartão, sem cartão não há promessa, e a IA sabe a hora", () => {
  const api = read("src/app/api/support/mika/route.ts"), desk = read("src/components/mika-help-desk.tsx"), card = read("src/components/reminder-card.tsx");
  assert.match(api, /agora são \$\{/);
  assert.match(api, /!handoff && claimsReady\(answer\)/);
  assert.match(desk, /handoff\?\.route === "reminder" \|\| handoff\?\.route === "deal"\) && saysYes\(question\)/);
  assert.match(card, /fetch\("\/api\/steps"/);
  assert.match(card, /busy\.current \|\| state === "done"/);
  for (const s of ["Sim", "ok", "Pode marcar", "confirmo!"]) assert.ok(r.saysYes(s), s);
  for (const s of ["Sim, mas às 15h", "não"]) assert.ok(!r.saysYes(s), s);
});
