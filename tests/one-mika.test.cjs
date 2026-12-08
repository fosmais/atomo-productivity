const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const read = p => fs.readFileSync(p, "utf8");

test("Uma MIKA só: one chat routes to concierge, lesson, task, journey and support", () => {
  const api = read("src/app/api/support/mika/route.ts");
  for (const r of ["concierge", "lesson", "task", "journey", "support"]) assert.match(api, new RegExp(`'${r}'`));
  assert.match(api, /function toHandoff/);
  assert.ok(api.includes(String.raw`/^\d{4}-\d{2}-\d{2}$/.test(p.task_date)`));   // task date validated
  assert.match(api, /needsTicket && !selfService && !handoff/);       // no ticket when routed
  const ui = read("src/components/mika-help-desk.tsx");
  assert.match(ui, /<AskMika key=\{handoff\.request\} initial=\{handoff\.request\} compact autoAsk \/>/);
  assert.match(ui, /\/mika-professora\?topic=/);
  assert.match(ui, /\/journey\?goal=/);
  assert.match(ui, /saveCloudPlan\("Tarefas manuais"/);              // task only after the person taps "Criar tarefa"
  assert.match(read("src/app/mika-professora/page.tsx"), /get\("topic"\)/);
  assert.match(read("src/app/dashboard/mika-journey-planner.tsx"), /searchParams\.get\("goal"\)/);
});
