const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const ts = require("typescript");
const read = p => fs.readFileSync(p, "utf8");
const js = src => ts.transpileModule(src, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true } }).outputText;
const lib = n => require(`../src/lib/mika-chat/${n}.ts`);
process.env.OPENAI_API_KEY ||= "test";

/** Small in-memory database: enough of the query builder to run the real core.ts from one message to the next. */
function fakeDb() {
  const rows = { links: [{ owner_id: "o", chat: "1", reminders: true }], messages: [], plans: [], tasks: [], events: [], event_reminders: [] };
  let n = 0;
  const from = name => {
    const f = []; let op = "select", patch = null, order = null, max = Infinity, head = false, made = null;
    const run = () => {
      if (op === "insert") return { data: made, error: null };
      let out = rows[name].filter(r => f.every(t => t(r)));
      if (op === "update") { out.forEach(r => Object.assign(r, patch)); return { data: out, error: null }; }
      if (order) out = [...out].sort((a, b) => (a[order[0]] < b[order[0]] ? -1 : 1) * (order[1] ? 1 : -1));
      return { data: head ? null : out.slice(0, max), count: out.length, error: null };
    };
    const q = {
      select: (_c, o) => { head = !!o?.head; return q; }, insert: r => { op = "insert"; made = { id: `${name}${++n}`, created_at: new Date(Date.now() + n).toISOString(), deleted_at: null, ...r }; rows[name].push(made); return q; },
      update: p => { op = "update"; patch = p; return q; },
      eq: (k, v) => { f.push(r => r[k] === v); return q; }, is: (k, v) => { f.push(r => (r[k] ?? null) === v); return q; }, gte: (k, v) => { f.push(r => r[k] >= v); return q; },
      order: (k, o) => { order = [k, o?.ascending !== false]; return q; }, limit: k => { max = k; return q; },
      single: async () => ({ data: made ?? run().data[0], error: null }), maybeSingle: async () => ({ data: run().data[0] ?? null, error: null }),
      then: (a, b) => Promise.resolve(run()).then(a, b),
    };
    return q;
  };
  return { rows, from };
}
function chat(answers) {
  const db = fakeDb(), asked = [];
  const fakes = {
    "server-only": {}, "@/lib/supabase/admin": { createSupabaseAdmin: () => db }, "@/lib/journey/mission-assessment": { EDUCATIONAL_MISSION: /x/ },
    openai: { __esModule: true, default: class { responses = { create: async a => { asked.push(a); const x = answers[a.input]; assert.ok(x, `IA não esperada: ${a.input}`); return { output_text: JSON.stringify({ reply: "", title: "", date: null, time: null, location: null, route_text: "", items: [], ...x }) }; } }; } },
    "@/lib/mika-chat/deal-chat": { chatDeal: async () => null }, "@/lib/mika-chat/agenda-items": lib("agenda-items"), "@/lib/mika-chat/agenda-query": lib("agenda-query"), "@/lib/mika-chat/reminder": lib("reminder"), "@/lib/mika-chat/when-reply": lib("when-reply"),
    "@/lib/mika-chat/agenda-view": { agendaView: async (_d, _o, r) => `VER ${r.label}` }, "@/lib/whatsapp/brain": require("../src/lib/whatsapp/brain.ts"),
  };
  const mod = { exports: {} };
  new Function("require", "module", "exports", js(read("src/lib/mika-chat/core.ts")))(n => fakes[n] ?? require(n), mod, mod.exports);
  let id = 0;
  const say = async text => { const sent = []; await mod.exports.handleChatMessage({ name: "Telegram", tables: { links: "links", codes: "codes", messages: "messages", idCol: "chat", msgIdCol: "key" }, send: async (_t, b) => { sent.push(b); return true; }, download: async () => null }, { id: String(++id), from: "1", kind: "text", text, mediaId: null, name: null }); return sent[0]; };
  const live = t => db.rows[t].filter(r => !r.deleted_at);
  return { say, live, asked, db };
}
const next = (() => { const d = new Date(Date.now() - 3 * 3_600_000 + 3 * 86_400_000).toISOString().slice(0, 10); return { iso: d, br: `${d.slice(8, 10)}/${d.slice(5, 7)}` }; })();
const spTime = iso => new Date(Date.parse(iso) - 3 * 3_600_000).toISOString().slice(0, 16);
const dentist = t => ({ [t]: { route: "event", title: "Dentista", date: next.iso } });

test("conversa real de 30/12 no Telegram: '05h' completa o dentista, e '17h' corrige", async () => {
  const ask = `Sim marca dentista para o dia ${next.br}`, c = chat(dentist(ask));
  assert.equal(await c.say("E amanhã"), `VER ${lib("agenda-query").agendaRange("amanhã", Date.now()).label}`);
  assert.match(await c.say("E no ano de 2027?"), /^VER 2027/);
  assert.match(await c.say(ask), new RegExp(`Anotei \\*Dentista\\* para ${next.br}\\. Que horas é\\?`));
  assert.deepEqual(c.live("tasks").map(t => [t.title, t.due_date]), [["Dentista", next.iso]]);
  const done = await c.say("05h");
  assert.match(done, new RegExp(`Agendado: Dentista, ${next.br} às 05:00`)); assert.match(done, /responda: \*17h\*/);
  assert.equal(c.live("tasks").length, 0);                                   // the note became the commitment
  assert.match(await c.say("17h"), new RegExp(`Mudei: \\*Dentista\\*, ${next.br} às 17:00`));
  assert.deepEqual(c.live("events").map(e => [e.title, spTime(e.starts_at)]), [["Dentista", `${next.iso}T17:00`]]);
  assert.equal(c.asked.length, 1);
});

test("resposta completa também funciona e não deixa tarefa repetida", async () => {
  const full = `Dentista ${next.br} às 15h`, c = chat({ ...dentist("marca dentista"), [full]: { route: "event", title: "Dentista", date: next.iso, time: "15:00" } });
  await c.say("marca dentista"); assert.match(await c.say(full), /Agendado/);
  assert.equal(c.live("tasks").length, 0); assert.equal(c.live("events").length, 1);
});

test("perguntar outro dia não mexe no que foi anotado; anotação antiga não é usada", async () => {
  const c = chat(dentist("marca dentista"));
  await c.say("marca dentista");
  assert.match(await c.say("E amanhã?"), /^VER/);
  assert.equal(c.live("tasks")[0].due_date, next.iso);
  c.db.rows.tasks[0].created_at = new Date(Date.now() - 20 * 60_000).toISOString();
  assert.match(await c.say("15h"), /O que é às 15:00\?/);
  assert.equal(c.live("events").length, 0);
});

test("'sim' solto e hora solta não viram conversa vazia", async () => {
  const c = chat({});
  assert.match(await c.say("Sim"), /não guardo a conversa/);
  assert.match(await c.say("05h"), /O que é às 05:00\?/);
  assert.equal(c.asked.length, 0);
  assert.match(read("src/lib/mika-chat/core.ts"), /Você NÃO vê as mensagens anteriores/);
});

test("só dia e hora, e nada mais", () => {
  const q = lib("agenda-query"), now = Date.parse("2026-12-30T23:38:00Z"), w = s => lib("when-reply").whenReply(s, x => q.agendaRange(x, now));
  assert.deepEqual(w("amanhã às 9h30"), { date: "2026-12-31", time: "09:30" });
  assert.deepEqual(w("3h da tarde"), { date: null, time: "15:00" });
  assert.deepEqual(w("dia 5"), { date: "2027-01-05", time: null });
  for (const s of ["dentista 15h", "10 pães", "25h", "E amanhã", "amanhã?", "comprar pão amanhã", "semana que vem"]) assert.equal(w(s), null, s);
});

test("períodos: mês e ano", () => {
  const q = lib("agenda-query"), now = Date.parse("2026-12-30T23:38:00Z"), d = s => { const r = q.agendaRange(s, now); return [r.from, r.to]; };
  assert.deepEqual(d("E no ano de 2027?"), ["2027-01-01", "2027-12-31"]);
  assert.deepEqual(d("mês que vem"), ["2027-01-01", "2027-01-31"]);
  assert.deepEqual(d("fevereiro"), ["2027-02-01", "2027-02-28"]);
  for (const s of ["E amanhã", "E essa semana ?", "E no ano de 2027?", "e em janeiro"]) assert.ok(q.onlyPeriod(s), s);
  for (const s of ["sim", "comprar pão amanhã", "marcar dia 5"]) assert.ok(!q.onlyPeriod(s), s);
});
