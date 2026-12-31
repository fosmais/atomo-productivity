const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const ts = require("typescript");
const read = p => fs.readFileSync(p, "utf8");
function loadTs(rel) {
  const out = ts.transpileModule(read(rel), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 }, fileName: rel }).outputText;
  const mod = { exports: {} };
  new Function("require", "module", "exports", out)(require, mod, mod.exports);
  return mod.exports;
}
const plan = loadTs("src/lib/reminders/plan.ts");
const NOW = Date.parse("2026-12-17T10:00:00Z"); // 07:00 São Paulo

test("nudges go out on days 3, 7 and 14 only (never daily nagging)", () => {
  assert.deepEqual([1, 2, 3, 4, 6, 7, 10, 14, 15, 30].filter(d => plan.isNudgeDay(d)), [3, 7, 14]);
  assert.equal(plan.isNudgeDay(null), false);
  assert.equal(plan.daysSince(["2026-12-14T09:00:00Z", null, "2026-12-10T00:00:00Z"], NOW), 3);
  assert.equal(plan.daysSince([null, undefined], NOW), null);
});

test("'começa em 15 min' fires once inside the 10–20 min window", () => {
  assert.equal(plan.startsSoon("2026-12-17T10:15:00Z", NOW), 15);
  assert.equal(plan.startsSoon("2026-12-17T10:09:00Z", NOW), null);
  assert.equal(plan.startsSoon("2026-12-17T10:25:00Z", NOW), null);
});

test("event reminders the person set read naturally", () => {
  const r = plan.eventReminderText("Dentista", "2026-12-18T13:00:00Z", 1440, "Clínica Sorriso");
  assert.match(r.title, /^⏰ Lembrete: Dentista/);
  assert.equal(r.body, "Amanhã às 10:00 · Clínica Sorriso.");
  assert.equal(plan.eventReminderText("Call", "2026-12-17T10:15:00Z", 15).body, "Às 07:15 (em 15 min).");
});

test("morning agenda lists the day and stays silent on an empty day", () => {
  assert.equal(plan.agendaMessage({ events: [], lessons: [], tasksToday: [], tasksOverdue: 0, nextMission: null }), null);
  const a = plan.agendaMessage({
    events: [{ title: "Reunião", starts_at: "2026-12-17T17:00:00Z" }, { title: "Academia", starts_at: "2026-12-17T11:00:00Z", location: "Smart Fit" }],
    lessons: [{ topic: "Inglês", scheduled_at: "2026-12-17T22:00:00Z" }],
    tasksToday: ["Pagar IPVA"], tasksOverdue: 2, nextMission: "Correr 2 km",
  });
  assert.equal(a.title, "☀️ Bom dia! Sua agenda de hoje");
  assert.equal(a.body, "Hoje: 2 compromissos · 1 aula · 3 tarefas. Primeiro: 08:00 Academia.");
  assert.match(a.long, /^☀️ Bom dia! Essa é a sua agenda de hoje:\n📅 08:00 · Academia \(Smart Fit\)\n📅 14:00 · Reunião\n📚 19:00 · Aula: Inglês\n☐ Pagar IPVA\n⚠️ 2 tarefas atrasadas\n🎯 Próximo passo do sonho: Correr 2 km$/);
});

test("idle tasks and comeback messages", () => {
  assert.match(plan.tasksIdleMessage(3, 5, 1).body, /^Faz 3 dias que você não revê suas tarefas: 5 pendentes, 1 atrasada\./);
  assert.match(plan.comebackMessage(7).body, /Faz 7 dias/);
});

test("chat text carries the link; the pause hint only rides on the daily agenda", () => {
  assert.equal(plan.chatText({ title: "T", body: "B", url: "/dashboard" }), "T\nB\n\n👉 https://www.myryra.com/dashboard");
  assert.match(plan.chatText({ title: "T", body: "B", long: "Agenda", url: "https://evil.example" }), /^Agenda\n\n👉 https:\/\/www\.myryra\.com\/hoje\n\(Para pausar/);
});

test("dispatcher sends every notice to the app and to the linked Telegram chat", () => {
  const d = read("src/app/api/push/dispatch/route.ts");
  assert.match(d, /from\("myryra_telegram_links"\)\.select\("owner_id,chat_id"\)\.eq\("reminders", true\)/);
  assert.match(d, /const owners = \[\.\.\.new Set\(\[\.\.\.subs\.map\(s => s\.owner_id\), \.\.\.telegramChat\.keys\(\)\]\)\]/);
  assert.match(d, /telegramSend\(chat, chatText\(n\)\)/);
  assert.match(d, /insert\(\{ owner_id: n\.owner, kind: n\.kind, ref: n\.ref \}\)/); // log first: never twice
  for (const k of ["agenda", "event_reminder", "event_soon", "tasks_idle"]) assert.match(d, new RegExp(`kind: "${k}"`));
  assert.match(d, /localNow\.getUTCHours\(\) === 7/);
  assert.match(d, /update\(\{ status: "sent", sent_at: now\.toISOString\(\) \}\)\.eq\("id", n\.reminderId\)/);
  const mig = read("supabase/migrations/20261217180000_reminders_everywhere.sql");
  for (const k of ["agenda", "event_reminder", "event_soon", "tasks_idle", "companion", "routine"]) assert.match(mig, new RegExp(`'${k}'`));
  assert.match(mig, /myryra_telegram_links add column if not exists reminders boolean not null default true/);
});

test("people can pause and resume reminders from the chat", () => {
  const { quickIntent, helpFor } = loadTs("src/lib/whatsapp/brain.ts");
  assert.deepEqual(quickIntent("parar lembretes"), { kind: "reminders", on: false });
  assert.deepEqual(quickIntent("Pausar notificações"), { kind: "reminders", on: false });
  assert.deepEqual(quickIntent("ativar lembretes"), { kind: "reminders", on: true });
  assert.deepEqual(quickIntent("/lembretes"), { kind: "reminders", on: true });
  assert.deepEqual(quickIntent("parar"), { kind: "unlink" });
  assert.match(helpFor("Telegram"), /parar lembretes/);
  assert.match(read("src/lib/mika-chat/core.ts"), /update\(\{ reminders: quick\.on \}\)\.eq\("owner_id", ownerId\)/);
});

test("WhatsApp never promises reminders it does not send", () => {
  const { helpFor, remindersInChat, REMINDERS_IN_APP } = loadTs("src/lib/whatsapp/brain.ts");
  assert.equal(remindersInChat("Telegram"), true);
  assert.equal(remindersInChat("WhatsApp"), false);
  assert.doesNotMatch(read("src/app/api/push/dispatch/route.ts"), /whatsapp/i); // when the dispatcher learns WhatsApp, update the wording too
  assert.doesNotMatch(helpFor("WhatsApp"), /às 7h|ativar lembretes/);
  assert.match(helpFor("WhatsApp"), /não por aqui/);
  assert.match(REMINDERS_IN_APP, /ainda não chegam pelo WhatsApp/);
  const core = read("src/lib/mika-chat/core.ts");
  assert.ok(core.indexOf("if (!remindersInChat(ch.name))") < core.indexOf("update({ reminders: quick.on })"));
});

test("no AI call lets the provider store the conversation", () => {
  const walk = d => fs.readdirSync(d, { withFileTypes: true }).flatMap(e => e.isDirectory() ? walk(`${d}/${e.name}`) : /\.tsx?$/.test(e.name) ? [`${d}/${e.name}`] : []);
  for (const f of walk("src")) {
    const s = read(f), calls = (s.match(/\bresponses\.create\(/g) ?? []).length;
    if (calls) assert.ok((s.match(/store: false/g) ?? []).length >= calls, f);
  }
});
