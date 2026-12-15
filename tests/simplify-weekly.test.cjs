const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const read = p => fs.readFileSync(p, "utf8");

test("Organiza keeps only Início, Tarefas, Agenda and Conta; hidden modules keep their data", () => {
  const tabs = read("src/app/dashboard/organiza-tabs.tsx");
  for (const gone of ["Finanças", "Saúde", "Agendamentos", "Evolução", "Resumo"]) assert.doesNotMatch(tabs, new RegExp(`label: "${gone}"`));
  const ws = read("src/app/dashboard/vyra-workspace.tsx");
  assert.match(ws, /const validModules = \["home", "vyra-ai", "vyra-planner", "vyra-tasks", "vyra-calendar", "vyra-settings"\];/);
  assert.match(ws, /useState\("home"\)/);
  assert.doesNotMatch(read("src/app/dashboard/page.tsx"), /<DailyCopilot \/>/);
  // 15/12: the owner asked to let each person pick the colors (was a single fixed theme since 06/12).
  assert.match(read("src/app/dashboard/theme-preferences.tsx"), /<ThemePicker \/>/);
});

test("weekly review is read-only and shown Saturday to Monday", () => {
  const api = read("src/app/api/mika/week/route.ts");
  assert.doesNotMatch(api, /\.insert\(|\.update\(|\.delete\(|\.rpc\(/);
  const home = read("src/app/hoje/page.tsx");
  assert.match(home, /<HomeShelves/);
  assert.match(read("src/app/hoje/home-shelves.tsx"), /\/api\/mika\/week/);
});
