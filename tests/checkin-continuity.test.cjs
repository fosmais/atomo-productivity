const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const ts = require("typescript");
const read = (f) => fs.readFileSync(f, "utf8");
const load = (f, stub = {}) => { const m = { exports: {} }; new Function("module", "exports", "require", ts.transpileModule(read(f), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText)(m, m.exports, (x) => stub[x] ?? {}); return m.exports; };

test("check-in das 20h: o link abre a conversa já com a pergunta da MIKA e respostas rápidas", () => {
  assert.match(read("src/app/api/push/dispatch/route.ts"), /url: `\/hoje\?checkin=\$\{o\.id\}#conversar`/);
  const desk = read("src/components/mika-help-desk.tsx");
  assert.match(desk, /params\.get\("checkin"\)/);
  assert.match(desk, /fetch\("\/api\/mika\/today"/);
  assert.match(desk, /setMessages\(\[\{ role: "assistant"/);
  assert.match(desk, /Travei nesse passo/);
});

test("Telegram: o check-in convida a responder ali mesmo, e a resposta leva a pergunta como contexto", () => {
  const { chatText } = load("src/lib/reminders/plan.ts");
  const msg = chatText({ title: "💬 A MIKA quer saber", body: 'Como está "Viagem"? Próximo passo: reservar hotel', url: "/hoje?checkin=abc#conversar" });
  assert.match(msg, /Me responda aqui mesmo/);
  assert.match(msg, /https:\/\/www\.myryra\.com\/hoje\?checkin=abc#conversar/);
  const bot = load("src/lib/telegram/bot.ts");
  const [m] = bot.parseUpdate({ update_id: 1, message: { chat: { id: 123, type: "private" }, from: { first_name: "Ana" }, text: "travei, não sei por onde começar", reply_to_message: { from: { is_bot: true }, text: msg } } });
  assert.match(m.replyTo, /A MIKA quer saber/);
  const core = read("src/lib/mika-chat/core.ts");
  assert.match(core, /understand\(ch, admin, ownerId, checkinContext\(m\.replyTo, text\)\)/);
  assert.match(core, /\[Contexto: a MIKA perguntou/);
});
