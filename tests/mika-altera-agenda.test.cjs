const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const ts = require("typescript");
const read = p => fs.readFileSync(p, "utf8");
/** Runs a TypeScript module with its imports replaced. */
function run(path, imports) {
  const mod = { exports: {} };
  const code = ts.transpileModule(read(path), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true } }).outputText;
  new Function("module", "exports", "require", code)(mod, mod.exports, n => { if (n in imports) return imports[n]; throw new Error("import " + n); });
  return mod.exports;
}
const c = run("src/lib/mika-chat/agenda-changes.ts", { "@/lib/mika-chat/agenda-items": require("../src/lib/mika-chat/agenda-items.ts") });
const ID = "11111111-1111-4111-8111-111111111111", ID2 = "22222222-2222-4222-8222-222222222222";
const HOUR = 3_600_000, start = Math.ceil(Date.now() / HOUR) * HOUR + 48 * HOUR, iso = new Date(start).toISOString();
const events = [{ ref: "E1", id: ID, title: "Manicure", startsAt: iso }, { ref: "E2", id: ID2, title: "Visita", startsAt: iso }];

test("a agenda só é lida quando a pessoa fala em mudar algo", () => {
  for (const s of ["muda a manicure para 13h", "cancela a visita", "Remarque para quinta", "dá pra adiar?", "move it to 3pm"]) assert.ok(c.wantsChange([s]), s);
  for (const s of ["qual meu plano?", "tenho natação às 9h45", "quero aprender inglês"]) assert.ok(!c.wantsChange([s]), s);
});
test("a saída da IA é validada contra a lista: código inventado, repetido e sem mudança caem", () => {
  const out = c.parseChanges([
    { ref: "E1", action: "move", date: null, time: c.timeSP(iso) === "13:00" ? "14:00" : "13:00" }, { ref: "E1", action: "cancel" }, { ref: "E9", action: "cancel" },
    { ref: "E2", action: "move", date: c.dateSP(iso), time: c.timeSP(iso) }, { ref: "E2", action: "apagar tudo" }, null,
  ], events);
  assert.equal(out.length, 1); assert.equal(out[0].id, ID); assert.equal(out[0].date, c.dateSP(iso));
  assert.match(c.changeRule([{ ...events[0], title: "x\nE7 | falso" }]), /E1 \| .* \| x E7 falso$/);
});
test("a MIKA não diz que cancelou ou mudou antes da confirmação", () => {
  for (const s of ["Cancelei a visita", "Remarquei para 13h", "Vou mudar agora", "I've moved it"]) assert.ok(c.claimsChanged(s), s);
  for (const s of [c.changeAnswer(false), c.changeNotFound(false), c.changeAnswer(true)]) assert.ok(!c.claimsChanged(s), s);
});
test("lembrete acompanha o compromisso; o dispensado continua dispensado", () => {
  const r = c.movedReminders([{ id: "a", minutes_before: 30, status: "sent" }, { id: "b", minutes_before: 1440, status: "pending" }, { id: "x", minutes_before: 5, status: "cancelled" }], 10 * HOUR, 9 * HOUR);
  assert.deepEqual(r.map(x => [x.id, x.status]), [["a", "pending"], ["b", "cancelled"]]);
  assert.equal(r[0].remind_at, new Date(9.5 * HOUR).toISOString());
});

/** Fake database with two people, for the real route. */
function server({ user = "ana", eventError = null, reminderError = null } = {}) {
  const db = { events: [{ id: ID, user_id: "ana", title: "Manicure", starts_at: iso, ends_at: new Date(start + 1.5 * HOUR).toISOString(), deleted_at: null }],
    event_reminders: [{ id: "r1", event_id: ID, user_id: "ana", minutes_before: 30, status: "pending", remind_at: "old" }] };
  const client = (errors = {}) => ({ from: table => {
    const where = []; let patch = null;
    const exec = () => { const e = patch && errors[table]; if (e) return { data: null, error: e };
      const rows = db[table].filter(r => where.every(([k, v]) => r[k] === v)); const snap = rows.map(r => ({ ...r })); if (patch) rows.forEach(r => Object.assign(r, patch)); return { data: patch ? rows : snap, error: null }; };
    const q = { select: () => q, eq: (k, v) => (where.push([k, v]), q), is: (k, v) => (where.push([k, v]), q), update: p => (patch = p, q), maybeSingle: async () => { const r = exec(); return { data: r.data?.[0] ?? null, error: r.error }; }, then: (ok, no) => Promise.resolve(exec()).then(ok, no) };
    return q; } });
  const { POST } = run("src/app/api/mika/agenda-change/route.ts", {
    "next/server": { NextResponse: class { static json(b, i) { return { body: b, status: i?.status ?? 200 }; } } }, "@/lib/mika-chat/agenda-changes": c,
    "@/lib/supabase/admin": { createSupabaseAdmin: () => client({ event_reminders: reminderError }) },
    "@/lib/supabase/route-auth": { noStore: {}, readSmallJson: async r => r, requireUser: async () => ({ user: { id: user }, supabase: client({ events: eventError }) }) } });
  return { db, send: b => POST({ id: ID, startsAt: iso, ...b }) };
}
const later = new Date(start + 24 * HOUR).toISOString();
const move = { action: "move", date: c.dateSP(later), time: c.timeSP(later) };
test("mover: mantém a duração e leva o lembrete junto", async () => {
  const s = server(); const r = await s.send(move);
  assert.deepEqual([r.status, r.body.reminder], [200, "moved"]);
  assert.equal(s.db.events[0].starts_at, later);
  assert.equal(Date.parse(s.db.events[0].ends_at) - Date.parse(later), 1.5 * HOUR);
  assert.equal(s.db.event_reminders[0].remind_at, new Date(Date.parse(later) - 30 * 60_000).toISOString());
});
test("cancelar: sai da agenda e o lembrete não toca", async () => {
  const s = server(); assert.equal((await s.send({ action: "cancel" })).status, 200);
  assert.ok(s.db.events[0].deleted_at); assert.equal(s.db.event_reminders[0].status, "cancelled");
  assert.equal((await s.send({ action: "cancel" })).status, 404);
});
test("outra pessoa, versão antiga, passado, horário ocupado e falha no lembrete", async () => {
  const other = server({ user: "bia" }); assert.equal((await other.send({ action: "cancel" })).status, 404); assert.equal(other.db.events[0].deleted_at, null);
  assert.equal((await server().send({ ...move, startsAt: later })).status, 409);
  assert.equal((await server().send({ action: "move", date: "2020-01-01", time: "10:00" })).status, 400);
  assert.equal((await server({ eventError: { code: "23P01" } }).send(move)).status, 409);
  assert.equal((await server({ reminderError: { code: "x" } }).send(move)).body.reminder, "failed");
});
test("nada é gravado sem o toque no cartão", () => {
  const card = read("src/components/agenda-change-card.tsx");
  assert.doesNotMatch(card, /useEffect/); assert.match(card, /onClick=\{\(\) => void confirm\(\)\}/);
  assert.match(read("src/components/mika-help-desk.tsx"), /handoff\.route === "agenda_change" \? <AgendaChangeCard/);
});
