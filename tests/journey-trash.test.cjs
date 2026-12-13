const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const read = p => fs.readFileSync(path.join(__dirname, "..", p), "utf8");

test("#58: sem DELETE físico de jornada; lixeira com restauração", () => {
  const sql = read("supabase/migrations/20261213150000_journeys_no_physical_delete.sql");
  assert.match(sql, /drop policy if exists journeys_delete_owner on public\.myryra_journeys/);
  assert.match(sql, /revoke delete on public\.myryra_journeys from anon, authenticated/);
  const route = read("src/app/api/journeys/[journeyId]/route.ts");
  assert.match(route, /data\.restore === true/);
  assert.match(route, /restoring \? \["archived"\]/);
  assert.doesNotMatch(route, /\.delete\(\)/);
  assert.match(read("src/app/journey/journey-trash.tsx"), /Lixeira de jornadas/);
  assert.match(read("src/app/journey/journey-trail.tsx"), /Mover esta meta para a lixeira/);
});

test("#64 ideias: dono-only, converter só com confirmação", () => {
  const sql = read("supabase/migrations/20261213160000_ideas.sql");
  assert.match(sql, /enable row level security/);
  assert.match(sql, /revoke all on public\.myryra_ideas from anon/);
  for (const op of ["select", "insert", "update", "delete"]) assert.match(sql, new RegExp(`ideas_owner_${op} on public\\.myryra_ideas for ${op}`));
  const page = read("src/app/ideias/page.tsx");
  assert.match(page, /window\.confirm\("Criar uma tarefa com esta ideia/);
  assert.match(page, /window\.confirm\("Apagar esta ideia de vez\?/);
  assert.match(page, /\/journey\?goal=/);
  assert.match(read("src/lib/auth/safe-return.ts"), /"\/ideias"/);
});

test("#88: integrações só com o que funciona", () => {
  const page = read("src/app/dashboard/page.tsx");
  assert.match(page, /<GoogleTasksImport \/>/);
  assert.match(page, /Assine a sua agenda MYRYRA/);
  assert.match(read("src/app/dashboard/task-kanban.tsx"), /calendar\.google\.com\/calendar\/render\?action=TEMPLATE/);
});
