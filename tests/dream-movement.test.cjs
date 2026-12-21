const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const read = p => fs.readFileSync(p, "utf8");

// "🌟 Sonho em movimento". SQL behaviour: scripts/test-dream-movement-sql.mjs (PGlite, 15 cenários).
const lib = () => import("../src/lib/dreams/movement.ts");

test("regras: custo, pequena ação, minutos e estimativas", async () => {
  const m = await lib();
  assert.equal(m.costOf(5000), 5000);
  assert.equal(m.costOf("120000"), 120000);
  assert.equal(m.costOf(-1), null);
  assert.equal(m.costOf(1.5), null);
  assert.equal(m.costOf(m.MAX_STEP_CENTS + 1), null);
  assert.equal(m.smallActionOf("  Pesquisar   3 preços. "), "Pesquisar 3 preços");
  assert.equal(m.smallActionOf("ok"), null);
  assert.equal(m.smallActionOf("Ver em www.loja.com"), null);
  assert.equal(m.smallActionOf("x".repeat(121)), null);
  assert.equal(m.minutesOf(2), 5);
  assert.equal(m.minutesOf(90), 60);
  assert.equal(m.minutesOf("x"), 10);
  assert.equal(m.roundEstimate(123456), 123000);
  assert.equal(m.roundEstimate(-5), 0);
});

test("resumo: total, o que falta (sem etapas concluídas) e ações", async () => {
  const m = await lib();
  const missions = [{ id: "a", title: "A", status: "completed" }, { id: "b", title: "B", status: "pending" }, { id: "c", title: "C", status: "pending" }];
  const plans = [{ missionId: "a", costCents: 1000, smallAction: null, actionMinutes: 10 }, { missionId: "b", costCents: 3000, smallAction: "Ligar", actionMinutes: 10 }, { missionId: "x", costCents: 9999, smallAction: "Ignorar", actionMinutes: 10 }];
  assert.deepEqual(m.summarize(missions, plans), { totalCents: 4000, remainingCents: 3000, pricedSteps: 2, actions: 1 });
});

test("ritmo do cofrinho por semana até o prazo", async () => {
  const m = await lib();
  assert.equal(m.weeklySaving(100000, 30000, "2027-01-18", "2026-12-21"), 17500); // 4 semanas
  assert.equal(m.weeklySaving(100000, 100000, "2027-01-18", "2026-12-21"), null);
  assert.equal(m.weeklySaving(100000, 0, null, "2026-12-21"), null);
  assert.equal(m.weeklySaving(100000, 0, "2026-12-01", "2026-12-21"), 100000); // prazo vencido: tudo numa semana
});

test("agenda: horário válido nos próximos 60 dias", async () => {
  const m = await lib();
  const now = new Date("2026-12-21T12:00:00Z");
  assert.ok(m.slotOf("2026-12-22T09:00:00.000Z", now));
  assert.equal(m.slotOf("2026-12-20T09:00:00Z", now), null);
  assert.equal(m.slotOf("2027-03-01T09:00:00Z", now), null);
  assert.equal(m.slotOf("amanhã", now), null);
  assert.equal(m.actionNotes("j", "m"), "Sonho em movimento · Jornada j · missão m.");
});

test("API: sessão, dono da jornada, limites e sem service role", () => {
  const r = read("src/app/api/journeys/[journeyId]/movement/route.ts");
  assert.match(r, /requireUser\(\)/);
  assert.match(r, /\.eq\("owner_id", userId\)/);
  assert.match(r, /readSmallJson\(request, 12_000\)/);
  assert.match(r, /upsert\(rows, \{ onConflict: "mission_id" \}\)/);
  assert.match(r, /Esta pequena ação já está na sua agenda\./);
  assert.doesNotMatch(r, /createSupabaseAdmin/);
  const s = read("src/app/api/journeys/[journeyId]/movement/suggest/route.ts");
  assert.match(s, /checkConciergeRateLimit\(user\.id\)/);
  assert.match(s, /aiLanguageRule\(localeFromRequest\(request\)\)/);
  assert.match(s, /store: false/);
  assert.match(s, /Nada de pagar, comprar ou assinar algo\./);
  assert.doesNotMatch(s, /\.upsert\(|\.insert\(/); // sugestão nunca grava sozinha
});

test("banco: RLS do dono, etapa da própria jornada e cofrinho próprio", () => {
  const sql = read("supabase/migrations/20261222090000_dream_movement.sql");
  assert.match(sql, /alter table public\.myryra_dream_step_plans enable row level security;/);
  assert.match(sql, /alter table public\.myryra_dream_money enable row level security;/);
  assert.match(sql, /revoke all on public\.myryra_dream_step_plans, public\.myryra_dream_money from anon, authenticated;/);
  assert.match(sql, /m\.journey_id = myryra_dream_step_plans\.journey_id and j\.owner_id = \(select auth\.uid\(\)\)/);
  assert.match(sql, /g\.user_id = \(select auth\.uid\(\)\)/);
  assert.match(sql, /on delete set null/);
});

test("tela: painel na jornada ativa, nada salvo sem tocar em Salvar e aviso de estimativa", () => {
  const trail = read("src/app/journey/journey-trail.tsx");
  assert.match(trail, /<DreamMovementPanel key=\{"move-" \+ current\.id\} journeyId=\{current\.id\} \/>/);
  const p = read("src/app/journey/dream-movement-panel.tsx");
  assert.match(p, /Os valores são estimativas para planejar, não orçamento nem orientação financeira\./);
  const suggest = p.slice(p.indexOf("async function suggest"), p.indexOf("async function save"));
  assert.doesNotMatch(suggest, /method: "PUT"/);
});
