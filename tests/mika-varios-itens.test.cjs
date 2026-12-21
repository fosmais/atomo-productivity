const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const a = require("../src/lib/mika-chat/agenda-items.ts");
const { saveAgendaItem } = a;
const read = p => fs.readFileSync(p, "utf8");
const day = { kind: "event", date: "2026-12-22", location: null };

test("conversa de 21/12: 3 compromissos + 1 preparo viram 4 itens, nenhum some", () => {
  const items = a.parseAgendaItems([
    { ...day, title: "Natação do filho", time: "09:45", remind_minutes: 25 },
    { ...day, title: "Organizar as coisas da natação", time: "08:30", remind_minutes: 10 },
    { ...day, title: "Manicure", time: "12:00", remind_minutes: 30 },
    { ...day, title: "Visita ao apartamento", time: "14:00", remind_minutes: 60 },
  ]);
  assert.deepEqual(items.map(i => [i.kind, i.time, i.remindMinutes]), [["event", "08:30", 10], ["event", "09:45", 30], ["event", "12:00", 30], ["event", "14:00", 60]]);
});

test("a saída da IA é validada: data falsa, sem hora, repetido, lixo e limite", () => {
  const items = a.parseAgendaItems([
    { ...day, title: "Sem hora", time: null }, { ...day, title: "Data falsa", date: "2026-02-31", time: "10:00" },
    { ...day, title: "Hora falsa", time: "25:00" }, { ...day, title: "Igual", time: "10:00" }, { ...day, title: "igual", time: "10:00" }, null, "x", { title: "" },
  ]);
  assert.equal(items.length, 4);
  assert.deepEqual(items.filter(i => i.kind === "event").map(i => i.title), ["Igual"]);
  assert.equal(items.find(i => i.title === "Data falsa").date, null);
  assert.deepEqual(a.parseAgendaItems("x"), []);
  assert.equal(a.parseAgendaItems(Array.from({ length: 30 }, (_, i) => ({ ...day, title: `Item ${i}`, time: "10:00" }))).length, a.MAX_AGENDA_ITEMS);
});

test("lembrete: horário de São Paulo e antecedência que ainda cabe", () => {
  const start = a.startMs("2026-12-22", "09:45");
  assert.equal(new Date(start).toISOString(), "2026-12-22T12:45:00.000Z");
  assert.equal(a.feasibleLead(start, 60, start - 3 * 3_600_000), 60);
  assert.equal(a.feasibleLead(start, 60, start - 20 * 60_000), 15);
  assert.equal(a.feasibleLead(start, 60, start - 60_000), null);
  assert.equal(a.feasibleLead(start, null, 0), null);
});

test("a MIKA não diz que salvou antes de salvar", () => {
  for (const s of ["Anotei suas tarefas para amanhã", "Criei uma rotina para amanhã às 8h", "Vou anotar suas três tarefas", "I've saved your tasks", "I'll add them"]) assert.ok(a.claimsSaved(s), s);
  for (const s of ["Preparei 4 itens para você confirmar.", a.preparedAnswer(4, false), a.preparedAnswer(1, true)]) assert.ok(!a.claimsSaved(s), s);
  const api = read("src/app/api/support/mika/route.ts");
  assert.match(api, /handoff\?\.route === "agenda"\) answer = preparedAnswer/);
  assert.match(api, /nothingSavedAnswer\(english\)/);
  assert.match(a.MIKA_AGENDA_RULE, /NUNCA é 'routine'/);
});

test("cartão: grava só no toque, item por item, sem duplicar ao tentar de novo", () => {
  const card = read("src/components/agenda-card.tsx");
  assert.doesNotMatch(card, /useEffect/);
  assert.match(card, /const pending = rows\.filter\(r => !isSaved\(r\)\)/);
  assert.match(card, /for \(const r of pending\)/);
  assert.match(card, /<PushToggle compact \/>/);
  assert.match(read("src/components/mika-help-desk.tsx"), /handoff\.route === "agenda" \? <AgendaCard/);
});

test("Telegram/WhatsApp: um registro por item e resposta só com o que foi salvo", () => {
  const core = read("src/lib/mika-chat/core.ts");
  assert.match(core, /if \(items\.length > 1\) return createMany/);
  assert.match(core, /if \(error \|\| !event\) \{ failed\.push/);
  assert.match(core, /Salvei \$\{saved\.length\} de \$\{items\.length\}/);
});

test("salvar: 4 itens geram 4 compromissos e 4 lembretes; falha no lembrete não vira novo compromisso", async () => {
  const events = [], reminders = [];
  const deps = { now: () => a.startMs("2026-12-21", "20:43"), saveTask: async () => {}, saveEvent: async e => { events.push(e); return `e${events.length}`; }, remind: async (id, lead) => { reminders.push([id, lead]); } };
  const items = a.parseAgendaItems([["Preparo", "08:30"], ["Natação", "09:45"], ["Manicure", "12:00"], ["Apartamento", "14:00"]].map(([title, time]) => ({ ...day, title, time, remind_minutes: 30 })));
  for (const i of items) assert.equal((await saveAgendaItem(i, deps)).state, "saved");
  assert.equal(events.length, 4); assert.equal(reminders.length, 4);
  assert.equal(events[1].startsAt, "2026-12-22T12:45:00.000Z");
  assert.equal((await saveAgendaItem(items[0], { ...deps, remind: async () => { throw new Error("x"); } })).state, "no_reminder");
  assert.equal((await saveAgendaItem(items[0], { ...deps, saveEvent: async () => { throw new Error("x"); } })).state, "error");
  const before = events.length;
  assert.equal((await saveAgendaItem(items[0], { ...deps, now: () => a.startMs("2026-12-23", "08:00") })).state, "error");
  assert.equal(events.length, before);
});
