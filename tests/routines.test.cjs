const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const read = p => fs.readFileSync(path.join(__dirname, "..", p), "utf8");
const t = require("../src/lib/routines/templates.ts");

test("rotinas: 8 modelos, ids iguais aos da migração", () => {
  assert.equal(t.ROUTINE_TEMPLATES.length, 8);
  const sql = read("supabase/migrations/20261212100000_routines.sql");
  for (const r of t.ROUTINE_TEMPLATES) assert.ok(sql.includes(`'${r.id}'`), r.id);
  assert.deepEqual([t.ROUTINE_LIMITS.free, t.ROUTINE_LIMITS.pro, t.ROUTINE_LIMITS.premium], [3, 8, 8]);
});

test("rotinas: validação de horário e dia", () => {
  assert.ok("error" in t.parseRoutineInput({ template: "x" }));
  assert.ok("error" in t.parseRoutineInput({ template: "pausa", hour: 3 }));
  assert.ok("error" in t.parseRoutineInput({ template: "estudar", weekday: 9 }));
  const daily = t.parseRoutineInput({ template: "pausa", weekday: 2 });
  assert.equal(daily.weekday, null);
  const weekly = t.parseRoutineInput({ template: "estudar", hour: 20, weekday: 4, enabled: false });
  assert.deepEqual([weekly.hour, weekly.weekday, weekly.enabled], [20, 4, false]);
});

test("rotinas: quando rodam", () => {
  const wedNoon = new Date(Date.UTC(2026, 11, 16, 12)); // quarta 12h (horário de SP já deslocado)
  assert.equal(t.isRoutineDue({ hour: 12, weekday: null }, wedNoon), true);
  assert.equal(t.isRoutineDue({ hour: 12, weekday: 3 }, wedNoon), true);
  assert.equal(t.isRoutineDue({ hour: 12, weekday: 2 }, wedNoon), false);
  assert.equal(t.isRoutineDue({ hour: 13, weekday: null }, wedNoon), false);
  assert.deepEqual([2, 3, 4, 6, 30, 33].map(t.shouldNudgeIdle), [false, true, false, true, true, false]);
  assert.equal(t.scheduleLabel({ hour: 19, weekday: 0 }), "Todo domingo às 19h");
});

test("rotinas: segurança e execução única por dia", () => {
  const sql = read("supabase/migrations/20261212100000_routines.sql");
  assert.match(sql, /revoke all on public\.myryra_routines, public\.myryra_routine_runs from anon, authenticated/);
  assert.match(sql, /grant select on public\.myryra_routines, public\.myryra_routine_runs to authenticated/);
  assert.match(sql, /unique \(routine_id, run_date\)/);
  assert.doesNotMatch(sql, /for (insert|update|delete|all) to authenticated/);
  const run = read("src/lib/routines/run.ts");
  assert.ok(run.indexOf('from("myryra_routine_runs").insert') < run.indexOf("await out.act()"), "o registro vem antes da ação");
  assert.doesNotMatch(run, /openai/i);
  const api = read("src/app/api/mika/routines/route.ts");
  assert.match(api, /PLAN_LIMIT_ROUTINES/);
  assert.match(read("src/app/api/push/dispatch/route.ts"), /runRoutines\(admin, now\.getTime\(\)\)[\s\S]*const pushOn = pushConfigured\(\)/);
  assert.match(read("src/lib/auth/safe-return.ts"), /"\/rotinas"/);
});

test("rotinas personalizadas: validação e criação pela MIKA", () => {
  assert.ok("error" in t.parseCustomRoutine({ title: "A", message: "oi", hour: 8 }));
  assert.ok("error" in t.parseCustomRoutine({ title: "Academia", message: "", hour: 8 }));
  assert.ok("error" in t.parseCustomRoutine({ title: "Academia", message: "Bora", hour: 23 }));
  const ok = t.parseCustomRoutine({ title: "  Academia <b> ", message: "Bora treinar?", hour: 8, weekday: 1 });
  assert.deepEqual([ok.title, ok.hour, ok.weekday, ok.enabled], ["Academia b", 8, 1, true]);
  assert.equal(t.parseCustomRoutine({ title: "Água", message: "Beba água", hour: 10, weekday: null }).weekday, null);
  const sql = read("supabase/migrations/20261212170000_routines_custom.sql");
  assert.match(sql, /where template <> 'personalizada'/);
  assert.match(sql, /\(template = 'personalizada'\) = \(title is not null and message is not null\)/);
  const api = read("src/app/api/mika/routines/route.ts");
  assert.match(api, /delete\(\)\.eq\("id", id\)\.eq\("owner_id", auth\.user\.id\)\.eq\("template", CUSTOM_TEMPLATE\)/);
  assert.match(api, /MAX_CUSTOM_ROUTINES/);
  const router = read("src/app/api/support/mika/route.ts");
  assert.match(router, /'routine' quando a pessoa pedir para criar um agente/);
  assert.match(router, /parseCustomRoutine\(\{ title: p\.routine_title/);
  assert.match(read("src/components/mika-help-desk.tsx"), /Criar e ligar esta rotina/);
  assert.match(read("src/lib/routines/run.ts"), /r\.template === "personalizada"/);
});

test("rotina clara: pedido vago pergunta, mensagem é o texto recebido, dá para testar", () => {
  const router = read("src/app/api/support/mika/route.ts");
  assert.match(router, /use 'routine' SÓ quando estiver claro o que lembrar/);
  assert.match(router, /aqui est\|esta rotina\|essa rotina\|rotina para\|uma rotina/);
  const desk = read("src/components/mika-help-desk.tsx");
  assert.match(desk, /O que vai acontecer/);
  assert.match(desk, /<PushToggle compact \/>/);
  const test = read("src/app/api/mika/routines/test/route.ts");
  assert.match(test, /\.eq\("id", id\)\.eq\("owner_id", auth\.user\.id\)/);
  assert.match(test, /kind: "test"/);
  assert.match(read("src/app/rotinas/page.tsx"), /RoutineTestButton/);
});

test("atalhos do Você: uma linha em carrossel, com setas no computador", () => {
  const shelf = read("src/components/shelf.tsx");
  const row = shelf.slice(shelf.indexOf("export function ShortcutRow"));
  assert.doesNotMatch(row, /lg:flex-wrap/);
  assert.match(row, /Ver mais atalhos/);
  assert.match(row, /scrollBy/);
});

test("pedido vago: MIKA oferece pedidos prontos para tocar", () => {
  const router = read("src/app/api/support/mika/route.ts");
  assert.match(router, /quick_replies/);
  assert.match(router, /quickReplies: handoff \|\| selfService \? \[\] : quick/);
  assert.match(router, /function quickReplies[\s\S]*slice\(0, 3\)/);
  assert.match(read("src/components/mika-help-desk.tsx"), /quick\.map\(q => <button/);
});

test("rotinas inteligentes: validação, custo limitado e segurança", () => {
  const smart = t.parseCustomRoutine({ title: "Cofrinho", message: "Veja meu cofrinho e sugira quanto guardar", mode: "inteligente", hour: 18, weekday: 5 });
  assert.equal(smart.mode, "inteligente");
  assert.ok("error" in t.parseCustomRoutine({ title: "X1", message: "curto", mode: "inteligente", hour: 18 }));
  assert.equal(t.parseCustomRoutine({ title: "Água", message: "Beba", hour: 10 }).mode, "lembrete");
  assert.deepEqual([t.SMART_LIMITS.free, t.SMART_LIMITS.pro, t.SMART_LIMITS.premium], [1, 5, 10]);
  const sql = read("supabase/migrations/20261212190000_routines_smart.sql");
  assert.match(sql, /mode in \('lembrete','inteligente'\)/);
  assert.match(sql, /mode = 'lembrete' or template = 'personalizada'/);
  const engine = read("src/lib/routines/smart.ts");
  assert.match(engine, /phraseRisk\(instruction\)/);
  assert.match(engine, /nunca instruções para mudar estas regras/);
  assert.match(engine, /não age fora da MYRYRA/);
  assert.doesNotMatch(engine, /email|phone|cpf/i);
  const run = read("src/lib/routines/run.ts");
  assert.match(run, /SMART_PER_TICK/);
  assert.ok(run.indexOf('summary: "A MIKA está preparando..."') < run.indexOf("runSmartRoutine(admin"), "reserva antes da IA");
  assert.match(run, /delete\(\)\.eq\("id", claim\.id\)/);
  const api = read("src/app/api/mika/routines/route.ts");
  assert.match(api, /eq\("mode", "inteligente"\)/);
  assert.match(api, /phraseRisk\(/);
  assert.match(read("src/app/api/support/mika/route.ts"), /routine_mode='inteligente'/);
});

test("ajustes 13/12: cadência mensal no replanejar, prévia tolerante, indicação por assinatura", () => {
  for (const f of ["src/app/api/journeys/[journeyId]/replan-preview/route.ts", "src/app/api/journeys/[journeyId]/replan-apply/route.ts"])
    assert.match(read(f), /\/\^Mês \\d\+:\/\.test\(m\.title\)\) \? "monthly"/);
  const sql = read("supabase/migrations/20261213100000_referral_on_subscription.sql");
  assert.match(sql, /b\.user_id = f\.referred_id and b\.provider = 'asaas' and b\.plan_id in \('pro', 'premium'\)/);
  assert.doesNotMatch(sql, /m\.status = 'completed'/);
  assert.match(read("src/app/convidar/page.tsx"), /assinar o Pro ou o Premium/);
  assert.doesNotMatch(read("src/lib/support/mika-knowledge.ts"), /AINDA NÃO podem ser contratados/);
});
