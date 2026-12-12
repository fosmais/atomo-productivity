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
  assert.match(read("src/app/api/push/dispatch/route.ts"), /runRoutines\(admin, now\.getTime\(\)\)[\s\S]*if \(!pushConfigured\(\)\)/);
  assert.match(read("src/lib/auth/safe-return.ts"), /"\/rotinas"/);
});
