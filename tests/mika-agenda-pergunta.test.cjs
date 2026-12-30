const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const q = require("../src/lib/mika-chat/agenda-query.ts");
const r = require("../src/lib/mika-chat/reminder.ts");
const read = p => fs.readFileSync(p, "utf8");
const NOW = Date.parse("2026-12-30T23:24:00Z"); // quarta, 20:24 em São Paulo

test("Telegram 30/12: perguntar os compromissos mostra a agenda, não pede para criar um", () => {
  for (const s of ["Quais são os meus compromissos para hoje ?", "o que tenho amanhã?", "O que eu tenho pra hoje", "tenho alguma coisa sexta?", "Mostra minha agenda da semana", "quero ver minha agenda", "minha agenda", "agenda de amanhã", "tarefas de hoje", "tenho reunião amanhã?", "estou livre sábado?", "tem algo marcado dia 31?", "Oi, quais minhas tarefas?"]) assert.ok(q.asksAgenda(s), s);
});

test("criar, contar algo novo, mudar ou perguntar do app não vira consulta", () => {
  for (const s of ["marcar dentista amanhã às 15h", "tenho consulta amanhã às 15h", "tenho dentista quinta 15h", "tenho reunião amanhã", "cancelar meu compromisso de amanhã", "quero marcar um compromisso", "me lembre da reunião de amanhã", "anotar comprar pão", "como funciona a agenda?", "qual o limite de tarefas do meu plano?", "agenda dentista amanhã 9h", "o que é MYRYRA?", "Quais são os planos?"]) assert.ok(!q.asksAgenda(s), s);
});

test("dias perguntados, em São Paulo", () => {
  const d = (s, date) => { const x = q.agendaRange(s, NOW, date); return [x.from, x.to]; };
  assert.deepEqual(d("hoje"), ["2026-12-30", "2026-12-30"]);
  assert.deepEqual(d("amanhã"), ["2026-12-31", "2026-12-31"]);
  assert.deepEqual(d("depois de amanhã"), ["2027-01-01", "2027-01-01"]);
  assert.deepEqual(d("sexta"), ["2027-01-01", "2027-01-01"]);
  assert.deepEqual(d("esta semana"), ["2026-12-30", "2027-01-03"]);
  assert.deepEqual(d("semana que vem"), ["2027-01-04", "2027-01-10"]);
  assert.deepEqual(d("fim de semana"), ["2027-01-02", "2027-01-03"]);
  assert.deepEqual(d("dia 5"), ["2027-01-05", "2027-01-05"]);
  assert.deepEqual(d("minha consulta", "2027-02-01"), ["2027-02-01", "2027-02-01"]);
  assert.deepEqual(d("minha agenda"), ["2026-12-30", "2027-01-05"]);
});

test("a resposta traz só o que existe; dia vazio diz isso e mostra o próximo", () => {
  const today = q.agendaRange("hoje", NOW), dentist = { title: "Dentista", startsAt: "2026-12-31T18:00:00Z" };
  assert.equal(q.agendaText(today, { events: [], tasks: [], next: dentist }, NOW), "Você não tem nada marcado (hoje, 30/12).\nSeu próximo compromisso: *Dentista*, quinta, 31/12 às 15:00.");
  const t = q.agendaText(today, { events: [{ title: "Lembrete", startsAt: "2026-12-30T23:17:00Z" }], tasks: [{ title: "Comprar pão", due: "2026-12-30" }], next: dentist }, NOW);
  assert.match(t, /📅 20:17 · Lembrete \(já passou\)\n✅ Comprar pão \(tarefa\)\n\nVer no app/);
  assert.match(q.agendaText(q.agendaRange("semana", NOW), { events: [dentist], tasks: [], next: dentist }, NOW), /📅 quinta, 31\/12 às 15:00 · Dentista/);
  assert.match(read("src/lib/mika-chat/agenda-view.ts"), /if \(events\.error \|\| tasks\.error \|\| lessons\.error\) return "Não consegui/);
});

test("mensageiros: 'me lembre daqui a 5 minutos' com o título certo", () => {
  for (const [s, title, minutes] of [["Me lembre daqui a 5 minutos de beber água", "Beber água", 5], ["me lembre de tirar o bolo do forno em 40 minutos", "Tirar o bolo do forno", 40], ["Mika, me avisa daqui a meia hora", "Lembrete", 30], ["lembrar em 2 horas: ligar para o João", "Ligar para o João", 120], ["Me lembre daqui 1h por e-mail que eu tenho que pagar a conta de luz", "Pagar a conta de luz", 60]]) assert.deepEqual(r.chatReminder(s), { title, minutes }, s);
  for (const s of ["reunião daqui a 2 horas", "anotar comprar pão", "me lembre 30 minutos antes da reunião", "me lembre amanhã às 9h"]) assert.equal(r.chatReminder(s), null, s);
});

test("ordem no núcleo: lembrete e consulta vêm antes de 'criar'; e-mail só quando o canal não avisa", () => {
  const core = read("src/lib/mika-chat/core.ts");
  const i = s => { const n = core.indexOf(s); assert.ok(n > 0, s); return n; };
  assert.ok(i("chatReminder(text)") < i("asksAgenda(text)"));
  assert.ok(i("asksAgenda(text)") < i('quick?.kind === "ask_event"'));
  assert.match(core, /p_email: !here/);
  assert.match(core, /agora são/);
  assert.match(read("src/app/api/support/mika/route.ts"), /agendaView\(auth\.supabase, auth\.user\.id/);
});
