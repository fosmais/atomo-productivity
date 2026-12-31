const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const ts = require("typescript");
const read = p => fs.readFileSync(p, "utf8");
function loadTs(rel) {
  const out = ts.transpileModule(read(rel), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 }, fileName: rel }).outputText;
  const mod = { exports: {} };
  new Function("require", "module", "exports", out)(require, mod, mod.exports);
  return mod.exports;
}
/** Runs the real core.ts with fakes for the database, the AI and the app's own modules. */
function loadCore({ linked, unlinkedToday = 1, ai }) {
  const calls = { ai: [], writes: [] };
  const brain = loadTs("src/lib/whatsapp/brain.ts");
  const table = name => {
    const q = { head: false };
    const p = new Proxy({}, { get: (_, k) => {
      if (k === "then") return undefined;
      if (k === "insert") return row => { if (!name.endsWith("_messages")) calls.writes.push([name, row]); return Object.assign(Promise.resolve({ error: null }), { select: () => ({ single: async () => ({ data: { id: "x" }, error: null }) }) }); };
      if (k === "select") return (_c, o) => { q.head = !!o?.head; return p; };
      if (k === "maybeSingle") return async () => ({ data: name.endsWith("_links") && linked ? { owner_id: "o", reminders: true } : name === "plans" ? { id: "p" } : null });
      if (k === "gte") return () => Promise.resolve({ count: unlinkedToday });
      return () => p;
    } });
    return p;
  };
  const fakes = {
    "server-only": {}, "@/lib/supabase/admin": { createSupabaseAdmin: () => ({ from: table, rpc: async (fn, a) => { calls.writes.push([fn, a]); return { data: "step", error: null }; } }) },
    openai: { __esModule: true, default: class { responses = { create: async a => { calls.ai.push(a); return { output_text: JSON.stringify(ai) }; } }; } },
    "@/lib/journey/mission-assessment": { EDUCATIONAL_MISSION: /x/ }, "@/lib/mika-chat/agenda-items": { parseAgendaItems: () => [], feasibleLead: () => null, startMs: (d, t) => Date.parse(`${d}T${t}:00-03:00`) },
    "@/lib/mika-chat/deal-chat": { chatDeal: async () => null }, "@/lib/mika-chat/agenda-query": require("../src/lib/mika-chat/agenda-query.ts"), "@/lib/mika-chat/when-reply": require("../src/lib/mika-chat/when-reply.ts"), "@/lib/mika-chat/reminder": require("../src/lib/mika-chat/reminder.ts"),
    "@/lib/mika-chat/agenda-view": { agendaView: async (_db, owner, range) => `AGENDA ${owner} ${range.label}` },
    "@/lib/whatsapp/brain": brain,
  };
  const out = ts.transpileModule(read("src/lib/mika-chat/core.ts"), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true } }).outputText;
  const mod = { exports: {} };
  new Function("require", "module", "exports", out)(n => fakes[n] ?? require(n), mod, mod.exports);
  return { ...mod.exports, calls, brain };
}
const say = async (core, channel, text) => {
  const sent = [];
  await core.handleChatMessage({ name: "WhatsApp", tables: { links: "wa_links", codes: "wa_codes", messages: "wa_messages", idCol: "wa_id", msgIdCol: "id" }, send: async (_t, b) => { sent.push(b); return true; }, download: async () => null, ...channel }, { id: "1", from: "5511900000001", kind: "text", text, mediaId: null, name: null });
  return sent;
};
const reply = (route, text) => ({ route, reply: text, title: "Treino", date: null, time: null, location: null, route_text: "treino", items: [] });
process.env.OPENAI_API_KEY ||= "test";

test("limit, alert and texts", () => {
  const { monthlyLimit, alertAt, ownerAlert, monthStart, RESERVE, LIMIT_NOTICE } = loadTs("src/lib/whatsapp/quota-rules.ts");
  for (const bad of [undefined, "", "abc", "0", "-5", "1.5"]) assert.equal(monthlyLimit(bad), 950);
  assert.equal(monthlyLimit("20000"), 20000);
  assert.ok(950 + RESERVE <= 1000);
  assert.equal(alertAt(950), 800); assert.equal(alertAt(20000), 16000);
  assert.equal(ownerAlert(799, 950), null); assert.equal(ownerAlert(801, 950), null);
  assert.match(ownerAlert(800, 950).subject, /800 de 950/);
  assert.match(ownerAlert(950, 950).subject, /limite do mês atingido/);
  assert.equal(monthStart(Date.parse("2027-01-01T02:59:00Z")), "2026-12-01"); assert.equal(monthStart(Date.parse("2027-01-01T03:00:00Z")), "2027-01-01");
  assert.match(LIMIT_NOTICE, /Não registrei/);
});

test("WhatsApp sends only through the counter, behind the gate", () => {
  const hook = read("src/app/api/whatsapp/webhook/route.ts");
  assert.match(hook, /send: sendCounted/); assert.match(hook, /gate: monthOpen/); assert.match(hook, /focused: true/);
  assert.doesNotMatch(read("src/app/api/telegram/webhook/route.ts"), /gate:|focused:/);
});

test("closed month: nothing goes to the AI, nothing is saved, nothing is answered", async () => {
  const core = loadCore({ linked: true, ai: reply("task", "ok") });
  assert.deepEqual(await say(core, { gate: async () => false }, "anotar comprar pão"), []);
  assert.deepEqual([core.calls.ai, core.calls.writes], [[], []]);
});

test("focused channel sends recipes and texts to the app; Telegram keeps writing them", async () => {
  const wa = loadCore({ linked: true, ai: reply("content", "Agachamento 3x10") });
  const [a] = await say(wa, { focused: true, gate: async () => true }, "crie um treino pra mim");
  assert.ok(a.startsWith(wa.brain.FOCUS_REPLY)); assert.match(a, /missões semanais/); assert.doesNotMatch(a, /Agachamento/);
  assert.ok(wa.calls.ai[0].instructions.includes(wa.brain.FOCUS_RULE));
  const tg = loadCore({ linked: true, ai: reply("content", "Agachamento 3x10") });
  assert.match((await say(tg, { name: "Telegram" }, "crie um treino pra mim"))[0], /Agachamento/);
  assert.ok(!tg.calls.ai[0].instructions.includes(tg.brain.FOCUS_RULE));
});

test("tasks still work on the focused channel", async () => {
  const core = loadCore({ linked: true, ai: reply("none", "") });
  assert.match((await say(core, { focused: true, gate: async () => true }, "anotar comprar pão"))[0], /✅ Anotado: comprar pão/);
  assert.equal(core.calls.writes.filter(([t]) => t === "tasks").length, 1);
});

test("someone without an account cannot spend the month", async () => {
  const gate = async () => true;
  assert.equal((await say(loadCore({ linked: false, unlinkedToday: 3 }), { gate }, "oi")).length, 1);
  assert.equal((await say(loadCore({ linked: false, unlinkedToday: 4 }), { gate }, "oi")).length, 0);
  assert.equal((await say(loadCore({ linked: false, unlinkedToday: 9 }), { name: "Telegram" }, "oi")).length, 1); // free channel: unchanged
});

test("asking the agenda reads it: no AI, nothing created, in both channels", async () => {
  for (const channel of [{ name: "Telegram" }, { focused: true }]) {
    const core = loadCore({ linked: true, ai: reply("event", "") });
    assert.match((await say(core, channel, "Quais são os meus compromissos para hoje ?"))[0], /^AGENDA o hoje, /);
    assert.deepEqual([core.calls.ai, core.calls.writes], [[], []]);
  }
  const core = loadCore({ linked: true, ai: { ...reply("view", ""), date: "2027-01-15" } });
  assert.equal((await say(core, { name: "Telegram" }, "que dia mesmo é o dentista"))[0], "AGENDA o 15/01");
});

test("'me lembre daqui a 5 minutos': real reminder; here on Telegram, by e-mail on WhatsApp", async () => {
  for (const [channel, email, where] of [[{ name: "Telegram" }, false, /aqui no Telegram/], [{ focused: true }, true, /no e-mail da sua conta/]]) {
    const core = loadCore({ linked: true, ai: reply("task", "") }), before = Date.now();
    const [answer] = await say(core, channel, "Me lembre daqui a 5 minutos de beber água");
    assert.match(answer, /Lembrete marcado: \*Beber água\*/); assert.match(answer, where);
    const [[fn, a]] = core.calls.writes;
    assert.equal(fn, "myryra_step_create"); assert.equal(a.p_title, "Beber água"); assert.equal(a.p_email, email); assert.equal(a.p_owner, "o");
    const wait = Date.parse(a.p_at) - before; assert.ok(wait >= 5 * 60_000 && wait <= 6 * 60_000 + 1000, String(wait));
    assert.deepEqual(core.calls.ai, []);
  }
});

test("'lembrar às 9h de ...' with a time is a reminder at that time, and the AI knows the hour", async () => {
  const date = new Date(Date.now() + 5 * 86_400_000).toISOString().slice(0, 10);
  const core = loadCore({ linked: true, ai: { ...reply("event", ""), title: "Ligar para o João", date, time: "09:00" } });
  assert.match((await say(core, { name: "Telegram" }, "lembrar às 9h de ligar para o João"))[0], /Lembrete marcado: \*Ligar para o João\*.* às 09:00/);
  assert.equal(core.calls.writes[0][1].p_at, `${date}T12:00:00.000Z`);
  assert.match(core.calls.ai[0].instructions, /agora são \d{2}:\d{2}/);
});
